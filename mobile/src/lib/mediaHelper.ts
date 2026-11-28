import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import * as Crypto from 'expo-crypto';
import { decode } from 'base64-arraybuffer';
import type { MediaLimits } from './reportErrors';
import { supabase } from './supabase';

export interface SelectedMedia {
  uri: string;
  kind: 'photo' | 'video';
  mimeType: string;
  sizeBytes: number;
  durationSeconds?: number;
}

const COMPRESSION_STEPS: Array<{ width?: number; compress: number }> = [
  { width: 1600, compress: 0.8 },
  { width: 1280, compress: 0.6 },
  { width: 1024, compress: 0.45 },
  { width: 800, compress: 0.3 },
];

export async function getFileSizeBytes(uri: string): Promise<number> {
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists || typeof info.size !== 'number') {
    throw new Error('FILE_NOT_FOUND');
  }
  return info.size;
}

export async function compressPhotoWithinLimit(
  uri: string,
  maxImageKb: number
): Promise<{ uri: string; sizeBytes: number; mimeType: string }> {
  const maxBytes = maxImageKb * 1024;
  let currentUri = uri;

  for (const step of COMPRESSION_STEPS) {
    const actions: ImageManipulator.Action[] = step.width
      ? [{ resize: { width: step.width } }]
      : [];
    const result = await ImageManipulator.manipulateAsync(currentUri, actions, {
      compress: step.compress,
      format: ImageManipulator.SaveFormat.JPEG,
    });
    currentUri = result.uri;
    const sizeBytes = await getFileSizeBytes(currentUri);
    if (sizeBytes <= maxBytes) {
      return { uri: currentUri, sizeBytes, mimeType: 'image/jpeg' };
    }
  }

  throw new Error('ERR_IMAGE_TOO_LARGE');
}

export function validateVideoAgainstLimits(
  sizeBytes: number,
  durationMs: number | null | undefined,
  limits: MediaLimits
): string | null {
  if (typeof durationMs === 'number' && durationMs / 1000 > limits.max_video_seconds) {
    return 'report.videoTooLong';
  }
  if (sizeBytes <= 0 || sizeBytes > limits.max_video_mb * 1024 * 1024) {
    return 'report.videoTooLarge';
  }
  return null;
}

function generateRandomId(): string {
  const bytes = new Uint8Array(16);
  Crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function extensionFromMime(mimeType: string, kind: 'photo' | 'video'): string {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  if (mimeType === 'video/quicktime') return 'mov';
  if (mimeType === 'video/webm') return 'webm';
  return kind === 'photo' ? 'jpg' : 'mp4';
}

export async function uploadIssueMedia(
  userId: string,
  media: SelectedMedia
): Promise<string> {
  const base64 = await FileSystem.readAsStringAsync(media.uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const arrayBuffer = decode(base64);
  const ext = extensionFromMime(media.mimeType, media.kind);
  const storagePath = `${userId}/${generateRandomId()}.${ext}`;

  const { error } = await supabase.storage
    .from('issue-media')
    .upload(storagePath, arrayBuffer, {
      contentType: media.mimeType,
      upsert: false,
    });

  if (error) {
    throw error;
  }

  return storagePath;
}
