import { cartoonize } from './cartoon';

/** Center-crops an image file to a square JPEG of `size` pixels. */
export async function cropToSquareJpeg(file: Blob, size = 512): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Impossibile elaborare la foto');
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close?.();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Impossibile elaborare la foto'))), 'image/jpeg', 0.85),
  );
}

/** Square crop + comic-book effect: the only version of the photo that leaves the phone. */
export async function photoToCartoon(file: Blob, size = 512): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Impossibile elaborare la foto');
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close?.();
  const img = ctx.getImageData(0, 0, size, size);
  const out = cartoonize(img);
  ctx.putImageData(new ImageData(out.data as Uint8ClampedArray<ArrayBuffer>, size, size), 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Impossibile elaborare la foto'))), 'image/jpeg', 0.9),
  );
}
