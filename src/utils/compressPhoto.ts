export const MAX_PHOTO_DATA_URL_LENGTH = 175000;
export const PHOTO_DATA_URL_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

const ALLOWED_INPUT_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('Could not load this image. Please try a JPG, PNG, or WebP photo.'));
    img.src = src;
  });
}

function drawResizedJpeg(img: HTMLImageElement, maxDimension: number, quality: number): string {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (!naturalW || !naturalH) {
    throw new Error('The selected image appears to be empty.');
  }

  const scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
  const targetW = Math.max(1, Math.round(naturalW * scale));
  const targetH = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Your browser could not process this photo.');
  }

  // Fill with alabaster backdrop so transparent PNGs look clean as JPEGs
  ctx.fillStyle = '#FAF8F3';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Compresses and resizes a user-selected portrait photo strictly below Firestore
 * size constraints (<= 175,000 chars base64 JPEG) so it loads fast on mobile devices.
 */
export async function compressPortraitPhoto(file: File): Promise<string> {
  if (!file.type || !ALLOWED_INPUT_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Please choose a JPG, PNG, or WebP image file.');
  }

  if (file.size > 15 * 1024 * 1024) {
    throw new Error('That image is very large (over 15 MB). Please choose a smaller photo.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 420, quality: 0.78 },
    { maxDim: 360, quality: 0.7 },
    { maxDim: 300, quality: 0.62 },
    { maxDim: 240, quality: 0.55 },
  ];

  for (const attempt of attempts) {
    const result = drawResizedJpeg(img, attempt.maxDim, attempt.quality);
    if (result.length <= MAX_PHOTO_DATA_URL_LENGTH && PHOTO_DATA_URL_PATTERN.test(result)) {
      return result;
    }
  }

  throw new Error('Could not compress this photo small enough. Please choose a simpler image.');
}
