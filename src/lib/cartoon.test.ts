import { cartoonize, type Pixels } from './cartoon';

function image(w: number, h: number, f: (x: number, y: number) => [number, number, number]): Pixels {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = f(x, y);
      data.set([r, g, b, 255], (y * w + x) * 4);
    }
  return { data, width: w, height: h };
}
const px = (img: Pixels, x: number, y: number) => Array.from(img.data.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 3));
const INK = [0x1b, 0x1b, 0x2f];
const colours = (img: Pixels) => {
  const set = new Set<number>();
  for (let i = 0; i < img.data.length; i += 4) set.add((img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2]);
  return set.size;
};

test('cartoonize keeps size on flat images', () => {
  for (const c of [0, 255]) {
    const out = cartoonize(image(32, 32, () => [c, c, c]));
    expect(out.width).toBe(32);
    expect(out.height).toBe(32);
    expect(out.data.length).toBe(32 * 32 * 4);
    for (let y = 0; y < 32; y += 7) for (let x = 0; x < 32; x += 7) expect(px(out, x, y)).not.toEqual(INK);
  }
});

test('few colours', () => {
  const src = image(64, 64, (x, y) => [x * 4, y * 4, (x + y) * 2]);
  const out = cartoonize(src);
  expect(colours(out)).toBeLessThanOrEqual(126);
  expect(colours(out)).toBeLessThan(colours(src) / 10);
});

test('edges become dark', () => {
  const out = cartoonize(image(32, 32, (x) => (x < 16 ? [220, 30, 30] : [30, 30, 220])));
  for (let y = 4; y < 28; y++) expect(px(out, 16, y)).toEqual(INK);
  expect(px(out, 6, 16)).not.toEqual(INK);
  expect(px(out, 26, 16)).not.toEqual(INK);
});

test('alpha stays opaque', () => {
  const out = cartoonize(image(8, 8, () => [100, 150, 200]));
  for (let i = 3; i < out.data.length; i += 4) expect(out.data[i]).toBe(255);
});
