/** Raw RGBA pixels, same layout as the browser's ImageData. */
export type Pixels = { data: Uint8ClampedArray; width: number; height: number };

const INK = [0x1b, 0x1b, 0x2f];
const LEVELS = 5; // per channel → at most 125 flat colours
const EDGE_THRESHOLD = 150;

/** Separable box blur on the RGB channels, clamping at the borders. */
function boxBlur(src: Pixels, radius: number): Pixels {
  const { width: w, height: h } = src;
  const tmp = new Uint8ClampedArray(src.data.length);
  const out = new Uint8ClampedArray(src.data.length);
  const span = radius * 2 + 1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) sum += src.data[(y * w + Math.min(w - 1, Math.max(0, x + k))) * 4 + c];
        tmp[(y * w + x) * 4 + c] = sum / span;
      }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) sum += tmp[(Math.min(h - 1, Math.max(0, y + k)) * w + x) * 4 + c];
        out[(y * w + x) * 4 + c] = sum / span;
      }
      out[(y * w + x) * 4 + 3] = 255;
    }
  return { data: out, width: w, height: h };
}

/** Sobel gradient magnitude summed over the RGB channels. */
function edgeStrength(img: Pixels, x: number, y: number): number {
  const { width: w, height: h, data } = img;
  const at = (xx: number, yy: number, c: number) =>
    data[(Math.min(h - 1, Math.max(0, yy)) * w + Math.min(w - 1, Math.max(0, xx))) * 4 + c];
  let total = 0;
  for (let c = 0; c < 3; c++) {
    const gx =
      at(x + 1, y - 1, c) + 2 * at(x + 1, y, c) + at(x + 1, y + 1, c) -
      at(x - 1, y - 1, c) - 2 * at(x - 1, y, c) - at(x - 1, y + 1, c);
    const gy =
      at(x - 1, y + 1, c) + 2 * at(x, y + 1, c) + at(x + 1, y + 1, c) -
      at(x - 1, y - 1, c) - 2 * at(x, y - 1, c) - at(x + 1, y - 1, c);
    total += Math.hypot(gx, gy);
  }
  return total;
}

/** Comic-book effect: smooth flat colours plus dark outlines. */
export function cartoonize(img: Pixels): Pixels {
  const smooth = boxBlur(boxBlur(img, 2), 2);
  const lines = boxBlur(img, 1);
  const out = new Uint8ClampedArray(img.data.length);
  const step = 255 / (LEVELS - 1);
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      if (edgeStrength(lines, x, y) > EDGE_THRESHOLD) out.set(INK, i);
      else for (let c = 0; c < 3; c++) out[i + c] = Math.round(smooth.data[i + c] / step) * step;
      out[i + 3] = 255;
    }
  return { data: out, width: img.width, height: img.height };
}
