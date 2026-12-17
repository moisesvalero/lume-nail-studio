import { paint } from '../paint';
import type { Nail } from '../options';
import { trace, type Outline } from './contour';
import { sample, type Relighter } from './light';
import { gel } from './gel';

export function surface(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

// Recover the direction and brightness of the local illumination in nail coordinates.
// Sample only the bed, never the background underneath the new free edge.
function lighting(photo: HTMLCanvasElement, g: ReturnType<typeof gel>) {
  const patch = surface(16, 16).getContext('2d')!;
  const size = g.width * 0.74;
  patch.translate(8, 8);
  patch.scale(16 / size, 16 / size);
  patch.rotate(-g.angle);
  patch.translate(
    -g.root.x - Math.sin(g.angle) * g.width * 0.61,
    -g.root.y + Math.cos(g.angle) * g.width * 0.61,
  );
  patch.drawImage(photo, 0, 0);
  const data = patch.getImageData(0, 0, 16, 16).data;
  let lum = 0,
    slope = 0;
  for (let i = 0; i < 256; i++) {
    const l = (data[i * 4] + 2 * data[i * 4 + 1] + data[i * 4 + 2]) / 4;
    lum += l;
    slope += (l * ((i % 16) - 7.5)) / 8;
  }
  return {
    level: clamp(0.65 + lum / 256 / 510, 0.77, 1.08),
    side: clamp((slope / Math.max(1, lum)) * 3, -0.25, 0.25),
  };
}

// Evaluate the curved surface across each row of the actual silhouette. This
// makes reflections wrap around the tip instead of ending in a straight line.
function shade(
  pattern: ImageData,
  matte: boolean,
  g: ReturnType<typeof gel>,
  photo: HTMLCanvasElement,
  field?: Float32Array,
) {
  const { width, length, tip, angle, path } = g;
  const { level, side } = lighting(photo, g);
  const w = clamp(Math.round(width * 2), 72, 220),
    h = clamp(Math.round(length * 2), 112, 480);
  const layer = surface(w, h),
    c = layer.getContext('2d')!;
  c.scale(w / width, h / length);
  c.translate(width / 2, 0);
  c.rotate(-angle);
  c.translate(-tip.x, -tip.y);
  c.fill(trace(path));
  const frame = c.getImageData(0, 0, w, h),
    rgba = frame.data;
  const light = clamp(-0.36 * Math.cos(angle) - 0.23 * Math.sin(angle) + side, -0.68, 0.68);
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h,
      row = y * w;
    let left = 0,
      right = w - 1;
    while (left < right && !rgba[4 * (row + left) + 3]) left++;
    while (right > left && !rgba[4 * (row + right) + 3]) right--;
    const arc = Math.sin(Math.PI * v),
      span = right - left + 1;
    for (let x = left; x <= right; x++) {
      const idx = 4 * (row + x);
      const u = (2 * (x - left + 0.5)) / span - 1;
      const tx = 0.5 + ((Math.asin(u) / Math.PI) * span) / w;
      const src = 4 * (Math.floor(v * pattern.height) * pattern.width + Math.floor(tx * pattern.width));
      let shade: number, shine: number;
      if (field) {
        // Contact darkening stays inside the gel, including at the cuticle.
        shade = level * sample(field, u, v, 0) * (1 - 0.09 * v ** 12 - 0.05 * u ** 10);
        const luma = (pattern.data[src] + 2 * pattern.data[src + 1] + pattern.data[src + 2]) / 1020;
        shine = level * sample(field, u, v, matte ? 2 : 1) * (1 - 0.32 * luma ** 3);
      } else {
        const d = u - light * (0.58 + 0.67 * arc) - 0.07 * Math.sin(5 * v + angle);
        shade =
          level *
          (1.07 -
            0.225 * u * u -
            0.135 * u ** 8 -
            0.2 * v ** 16 -
            0.16 * (1 - v) ** 22 +
            0.18 * u * light);
        const diffuse = Math.exp(-d * d * 6) * arc;
        const streak = Math.exp(-((d / 0.074) ** 4) - ((v - 0.42) / 0.26) ** 6);
        const rim = Math.exp(-((Math.abs(u) - 0.88) ** 2) * 180) * arc;
        const glint = Math.exp(-((d + 0.07) ** 2) * 290 - (v - 0.26) ** 2 * 145);
        shine = matte
          ? 0.05 * diffuse
          : level * (0.12 * diffuse + 0.52 * streak + 0.12 * rim + 0.32 * glint);
      }
      for (let j = 0; j < 3; j++)
        rgba[idx + j] = pattern.data[src + j] * shade * (1 - shine) + 255 * shine;
      rgba[idx + 3] *= field ? 1 - 0.7 * v ** 22 - 0.13 * u ** 12 : 1 - 0.48 * v ** 19 - 0.075 * u ** 8;
    }
  }
  c.putImageData(frame, 0, 0);
  return layer;
}
export function manicure(
  photo: HTMLCanvasElement,
  outlines: Outline[],
  values: Nail[],
  samples: Map<number, ImageData>,
  relight?: Relighter,
) {
  const out = surface(photo.width, photo.height),
    ctx = out.getContext('2d')!;
  ctx.drawImage(photo, 0, 0);
  for (const id of samples.keys()) if (!values.some((v) => v.design === id)) samples.delete(id);
  for (const [i, outline] of outlines.entries()) {
    const nail = values[i],
      { design, finish } = nail;
    const g = gel(outline, nail);
    const { tip, width, length, angle } = g;
    if (width < 2 || length < 2) continue;
    if (!samples.has(design)) {
      const tex = paint(design);
      samples.set(design, tex.getContext('2d')!.getImageData(0, 0, tex.width, tex.height));
    }
    const layer = shade(samples.get(design)!, !!finish, g, photo, relight?.(photo, outline));
    ctx.save();
    if (relight) {
      // No drop shadow or image filtering may change pixels beyond the gel.
      ctx.clip(trace(g.path));
    } else {
      ctx.shadowColor = '#45192149';
      ctx.shadowBlur = width * 0.088;
      ctx.shadowOffsetX = width * 0.022;
      ctx.shadowOffsetY = width * 0.036;
    }
    ctx.translate(tip.x, tip.y);
    ctx.rotate(angle);
    ctx.drawImage(layer, -width / 2, 0, width, length);
    ctx.restore();
  }
  return out;
}
