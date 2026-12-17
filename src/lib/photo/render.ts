import { paint } from '../paint';
import type { Nail } from '../options';
import { center, trace, type Outline } from './contour';

export function surface(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function manicure(
  photo: HTMLCanvasElement,
  outlines: Outline[],
  values: Nail[],
  samples: Map<number, HTMLCanvasElement>,
) {
  const out = surface(photo.width, photo.height),
    ctx = out.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(photo, 0, 0);
  for (const id of samples.keys()) if (!values.some((v) => v.design === id)) samples.delete(id);
  for (const [i, { points, angle }] of outlines.entries()) {
    const { design, finish } = values[i];
    const mid = center(points),
      cs = Math.cos(angle),
      sn = Math.sin(angle);
    const xs = points.map((p) => (p.x - mid.x) * cs + (p.y - mid.y) * sn);
    const ys = points.map((p) => (p.y - mid.y) * cs - (p.x - mid.x) * sn);
    const left = Math.min(...xs),
      top = Math.min(...ys);
    const w = Math.max(...xs) - left,
      h = Math.max(...ys) - top;
    if (w < 2 || h < 2) continue;
    const x = Math.max(0, Math.floor(Math.min(...points.map((p) => p.x)))),
      y = Math.max(0, Math.floor(Math.min(...points.map((p) => p.y))));
    const bw = Math.min(out.width - x, Math.ceil(Math.max(...points.map((p) => p.x))) - x),
      bh = Math.min(out.height - y, Math.ceil(Math.max(...points.map((p) => p.y))) - y);
    if (bw <= 0 || bh <= 0) continue;
    const tile = surface(bw, bh),
      c = tile.getContext('2d')!;
    c.translate(-x, -y);
    c.clip(trace(points));
    c.translate(mid.x, mid.y);
    c.rotate(angle);
    if (!samples.has(design)) samples.set(design, paint(design));
    c.drawImage(samples.get(design)!, left, top, w, h);
    const layer = c.getImageData(0, 0, bw, bh),
      rgba = layer.data;
    const source = ctx.getImageData(x, y, bw, bh).data;
    let sum = 0,
      weight = 0;
    const luminance = (j: number) =>
      source[j] * 0.2126 + source[j + 1] * 0.7152 + source[j + 2] * 0.0722;
    for (let j = 0; j < rgba.length; j += 4) {
      sum += luminance(j) * rgba[j + 3];
      weight += rgba[j + 3];
    }
    const mean = sum / Math.max(1, weight);
    // Preserve local light and specular highlights while suppressing the original hue.
    for (let j = 0; j < rgba.length; j += 4) {
      if (!rgba[j + 3]) continue;
      const dx = x + ((j / 4) % bw) - mid.x,
        dy = y + Math.floor(j / 4 / bw) - mid.y;
      const u = ((dx * cs + dy * sn - left) / w - 0.5) * 2,
        v = (dy * cs - dx * sn - top) / h;
      const delta = (luminance(j) - mean) / Math.max(65, mean);
      const shade = Math.max(0.48, 1 + 0.65 * delta - 0.27 * u ** 4 - 0.16 * v ** 9);
      const sheen = finish
        ? 0.025
        : Math.min(
            0.85,
            Math.max(0, delta - 0.06) * 1.25 +
              0.29 * Math.exp(-((u + 0.42) ** 2) * 28) * Math.sin(Math.PI * v) ** 2,
          );
      for (let k = 0; k < 3; k++) rgba[j + k] = rgba[j + k] * shade * (1 - sheen) + 255 * sheen;
      rgba[j + 3] *= 0.97;
    }
    c.putImageData(layer, 0, 0);
    ctx.drawImage(tile, x, y);
  }
  return out;
}
