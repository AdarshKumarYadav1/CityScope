import { supabase } from './supabase';

export function isRpcMissingError(error: { code?: string; message?: string } | null | undefined): boolean {
  const msg = (error?.message ?? '').toLowerCase();
  return (
    error?.code === 'PGRST202' ||
    error?.code === '42883' ||
    msg.includes('could not find the function') ||
    (msg.includes('function') && msg.includes('does not exist'))
  );
}

export function isMissingColumnOrTableError(
  error: { code?: string; message?: string } | null | undefined
): boolean {
  const msg = (error?.message ?? '').toLowerCase();
  return (
    error?.code === '42703' ||
    error?.code === '42P01' ||
    error?.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

export function isValidUuid(value: string | null | undefined): boolean {
  if (!value) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

async function compressResolutionImage(file: File, maxKb = 480): Promise<{ blob: Blob; ext: string; mime: string }> {
  if (!file.type.startsWith('image/') || typeof document === 'undefined' || typeof URL === 'undefined') {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    return { blob: file, ext, mime: file.type || 'image/jpeg' };
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1400;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ blob: file, ext: 'jpg', mime: file.type || 'image/jpeg' });
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const attempt = (quality: number) => {
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve({ blob: file, ext: 'jpg', mime: file.type || 'image/jpeg' });
              return;
            }
            if (blob.size <= maxKb * 1024 || quality <= 0.35) {
              resolve({ blob, ext: 'jpg', mime: 'image/jpeg' });
              return;
            }
            attempt(Math.max(0.3, quality - 0.15));
          },
          'image/jpeg',
          quality
        );
      };

      attempt(0.82);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ blob: file, ext: 'jpg', mime: file.type || 'image/jpeg' });
    };
    img.src = objectUrl;
  });
}

export async function uploadResolutionPhoto(
  userId: string,
  file: File
): Promise<{ storagePath: string } | { error: string }> {
  const { blob, ext, mime } = await compressResolutionImage(file);
  const randomSuffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const storagePath = `${userId}/res-${randomSuffix}.${ext}`;

  const { error } = await supabase.storage
    .from('issue-media')
    .upload(storagePath, blob, { contentType: mime, upsert: false });

  if (error) {
    return { error: error.message };
  }
  return { storagePath };
}
