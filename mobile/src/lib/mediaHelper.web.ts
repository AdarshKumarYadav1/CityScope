import type { MediaLimits } from './reportErrors';
import { supabase } from './supabase';

export interface SelectedMedia {
  uri: string;
  kind: 'photo' | 'video';
  mimeType: string;
  sizeBytes: number;
  durationSeconds?: number;
}

const COMPRESSION_STEPS: Array<{ width: number; compress: number }> = [
  { width: 1600, compress: 0.8 },
  { width: 1280, compress: 0.6 },
  { width: 1024, compress: 0.45 },
  { width: 800, compress: 0.3 },
];

export async function getFileSizeBytes(uri: string): Promise<number> {
  const res = await fetch(uri);
  const blob = await res.blob();
  return blob.size;
}

function loadImageElement(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('IMAGE_LOAD_FAILED'));
    img.src = uri;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('CANVAS_EXPORT_FAILED'));
        else resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

export async function compressPhotoWithinLimit(
  uri: string,
  maxImageKb: number
): Promise<{ uri: string; sizeBytes: number; mimeType: string }> {
  const maxBytes = maxImageKb * 1024;
  const img = await loadImageElement(uri);

  for (const step of COMPRESSION_STEPS) {
    const scale = img.naturalWidth > step.width ? step.width / img.naturalWidth : 1;
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('CANVAS_UNAVAILABLE');
    }
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await canvasToJpegBlob(canvas, step.compress);
    if (blob.size <= maxBytes) {
      const objectUrl = URL.createObjectURL(blob);
      return { uri: objectUrl, sizeBytes: blob.size, mimeType: 'image/jpeg' };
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

export function readWebVideoDurationMs(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || typeof URL === 'undefined') {
      resolve(null);
      return;
    }
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      const durMs = Number.isFinite(video.duration) ? video.duration * 1000 : null;
      URL.revokeObjectURL(url);
      resolve(durMs);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    video.src = url;
  });
}

function generateRandomId(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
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
  const res = await fetch(media.uri);
  const blob = await res.blob();
  const arrayBuffer = await blob.arrayBuffer();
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
