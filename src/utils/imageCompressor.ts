export interface CompressedImageResult {
  blob: Blob;
  previewUrl: string;
  mimeType: 'image/webp' | 'image/jpeg';
  sizeBytes: number;
  width: number;
  height: number;
}

const MAX_TARGET_BYTES = 780 * 1024; // Strictly under 800KB budget
const DEFAULT_MAX_DIMENSION = 1800;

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

async function encodeCanvasUnderBudget(
  draw: (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, width: number, height: number) => void,
  initialWidth: number,
  initialHeight: number
): Promise<CompressedImageResult> {
  const mimeType: 'image/webp' | 'image/jpeg' = supportsWebP() ? 'image/webp' : 'image/jpeg';

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  let width = Math.max(1, Math.round(initialWidth));
  let height = Math.max(1, Math.round(initialHeight));
  let quality = 0.9;
  let blob: Blob | null = null;

  for (let attempt = 0; attempt < 8; attempt++) {
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    draw(canvas, ctx, width, height);

    blob = await canvasToBlob(canvas, mimeType, quality);
    if (blob.size <= MAX_TARGET_BYTES) {
      break;
    }

    if (quality > 0.5) {
      quality = Number((quality - 0.1).toFixed(2));
    } else {
      width = Math.max(256, Math.round(width * 0.82));
      height = Math.max(256, Math.round(height * 0.82));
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

/**
 * Client-side HTML5 Canvas image optimizer.
 * Resizes and adaptively compresses any user-uploaded photo to WebP/JPEG strictly under 800KB
 * before uploading to Cloudflare R2 for crisp high-resolution proofs with zero egress fees.
 */
export async function compressImage(
  file: File,
  maxDimension: number = DEFAULT_MAX_DIMENSION
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPEG, PNG, or WebP).');
  }

  const img = await loadImageElement(file);
  const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
  const targetWidth = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale));

  return encodeCanvasUnderBudget(
    (_canvas, ctx, width, height) => {
      ctx.drawImage(img, 0, 0, width, height);
    },
    targetWidth,
    targetHeight
  );
}

/**
 * Crops a user-selected source rectangle from an image into a square avatar (default 512x512)
 * and compresses it strictly under 800KB.
 */
export async function cropAndCompressImage(
  img: HTMLImageElement,
  cropRect: { sx: number; sy: number; sWidth: number; sHeight: number },
  outputSize: number = 512
): Promise<CompressedImageResult> {
  const safeSx = Math.max(0, Math.min(img.naturalWidth - 1, cropRect.sx));
  const safeSy = Math.max(0, Math.min(img.naturalHeight - 1, cropRect.sy));
  const safeSw = Math.max(1, Math.min(img.naturalWidth - safeSx, cropRect.sWidth));
  const safeSh = Math.max(1, Math.min(img.naturalHeight - safeSy, cropRect.sHeight));

  return encodeCanvasUnderBudget(
    (_canvas, ctx, width, height) => {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, safeSx, safeSy, safeSw, safeSh, 0, 0, width, height);
    },
    outputSize,
    outputSize
  );
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}
