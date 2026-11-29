export interface WebPickedFile {
  uri: string;
  type: 'image' | 'video';
  mimeType: string;
  fileSize: number;
  durationMs: number | null;
}

function readVideoDurationMs(file: File): Promise<number | null> {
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

export function pickFileFromBrowser(options: {
  accept: string;
  capture?: 'environment' | 'user';
}): Promise<WebPickedFile | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || typeof URL === 'undefined') {
      resolve(null);
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = options.accept;
    if (options.capture) {
      input.setAttribute('capture', options.capture);
    }

    let settled = false;
    const finish = (val: WebPickedFile | null) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('focus', onFocus);
      resolve(val);
    };

    const onFocus = () => {
      setTimeout(() => {
        if (!settled && (!input.files || input.files.length === 0)) {
          finish(null);
        }
      }, 400);
    };

    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        finish(null);
        return;
      }
      const isVideo = file.type.startsWith('video/');
      const durationMs = isVideo ? await readVideoDurationMs(file) : null;
      const uri = URL.createObjectURL(file);
      finish({
        uri,
        type: isVideo ? 'video' : 'image',
        mimeType: file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
        fileSize: file.size,
        durationMs,
      });
    };

    window.addEventListener('focus', onFocus);
    input.click();
  });
}
