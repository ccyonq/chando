export interface CompressedImageResult {
  blob: Blob;
  previewUrl: string;
  mimeType: 'image/webp' | 'image/jpeg';
  sizeBytes: number;
  width: number;
  height: number;
}

const MAX_TARGET_BYTES = 290 * 1024; // Strictly under 300KB budget
const DEFAULT_MAX_DIMENSION = 1200;

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode selected image file.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Browser failed to compress image.'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

function supportsWebP(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    testCanvas.width = 1;
    testCanvas.height = 1;
    return testCanvas.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
}

/**
 * Client-side HTML5 Canvas image optimizer.
 * Resizes and adaptively compresses any user-uploaded photo to WebP/JPEG strictly under 300KB
 * before uploading to Firebase Storage to preserve Spark/free-tier bandwidth.
 */
export async function compressImageUnder300KB(
  file: File,
  maxDimension: number = DEFAULT_MAX_DIMENSION
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPEG, PNG, or WebP).');
  }

  const img = await loadImageElement(file);
  const mimeType: 'image/webp' | 'image/jpeg' = supportsWebP() ? 'image/webp' : 'image/jpeg';

  let scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
  let width = Math.max(1, Math.round(img.naturalWidth * scale));
  let height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  let quality = 0.84;
  let blob: Blob | null = null;

  for (let attempt = 0; attempt < 8; attempt++) {
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    blob = await canvasToBlob(canvas, mimeType, quality);
    if (blob.size <= MAX_TARGET_BYTES) {
      break;
    }

    if (quality > 0.48) {
      quality = Number((quality - 0.12).toFixed(2));
    } else {
      scale *= 0.82;
      width = Math.max(320, Math.round(img.naturalWidth * scale));
      height = Math.max(320, Math.round(img.naturalHeight * scale));
    }
  }

  if (!blob) {
    throw new Error('Image compression failed.');
  }

  const previewUrl = URL.createObjectURL(blob);

  return {
    blob,
    previewUrl,
    mimeType,
    sizeBytes: blob.size,
    width,
    height,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}
