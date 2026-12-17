import { center, type Outline } from './contour';

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(x, hi));

// Follow the narrow crease from nail to skin at source resolution. A valley
// must have support along the tangent, not just one dark pixel of nail art.
export function fitFold(o: Outline, photo: ImageData, roll = 0, origin = { x: 0, y: 0 }): Outline {
  const { points, angle } = o;
  const mid = center(points),
    cs = Math.cos(angle),
    sn = Math.sin(angle);
  const radius = Math.max(...points.map((p) => Math.abs((p.x - mid.x) * cs + (p.y - mid.y) * sn)));
  if (radius < 5) return { ...o, roll };
  const { data, width, height } = photo;
  function channel(x: number, y: number, chroma: boolean) {
    // A cuticle can span only one or two pixels in a phone photo. Interpolate
    // before comparing nearby samples to avoid snapping to the pixel grid.
    const u = clamp(x - origin.x - 0.5, 0, width - 1),
      v = clamp(y - origin.y - 0.5, 0, height - 1);
    const left = Math.floor(u),
      top = Math.floor(v),
      fx = u - left,
      fy = v - top;
    const right = Math.min(left + 1, width - 1),
      bottom = Math.min(top + 1, height - 1);
    function at(col: number, row: number) {
      const i = 4 * (row * width + col);
      return chroma ? data[i + 2] - data[i + 1] : (data[i] + 2 * data[i + 1] + data[i + 2]) / 4;
    }
    return (
      (at(left, top) * (1 - fx) + at(right, top) * fx) * (1 - fy) +
      (at(left, bottom) * (1 - fx) + at(right, bottom) * fx) * fy
    );
  }
  const n = points.length;
  const normals = points.map((p, j) => {
    const a = points[(j + n - 1) % n],
      b = points[(j + 1) % n];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = (b.y - a.y) / len,
      ny = (a.x - b.x) / len;
    const base = clamp((ny * cs - nx * sn + 0.23) * 1.5, 0, 1);
    const step = Math.max(0.55, radius * 0.045);
    function sample(d: number, chroma = false) {
      const x = p.x + nx * d * step,
        y = p.y + ny * d * step;
      return (
        (2 * channel(x, y, chroma) +
          channel(x - ny * step * 2, y + nx * step * 2, chroma) +
          channel(x + ny * step * 2, y - nx * step * 2, chroma)) /
        4
      );
    }
    let peak = 0,
      shift = 0;
    for (let k = -4; k <= 5 && ny * cs - nx * sn > -0.32; k += 0.5) {
      const inside = sample(k - 3),
        outside = sample(k + 3),
        valley = sample(k);
      const groove =
        Math.min(inside - valley, outside - valley) * 0.8 + (inside + outside - 2 * valley) * 0.1;
      // A low-contrast fold sometimes has only a pink-to-skin transition.
      const change = sample(k - 2, true) - sample(k + 2, true);
      const boundary = Math.min(20, change) * 0.72 + clamp(inside - outside, 0, 45) * 0.19;
      const score = Math.max(groove, boundary) - Math.abs(k) * 1.35;
      if (score > peak) {
        peak = score;
        shift = k;
      }
    }
    // Leave the actual fold visible. Compensate for the inward rounding of the spline.
    const rounding = clamp(((2 * p.x - a.x - b.x) * nx + (2 * p.y - a.y - b.y) * ny) / 8, 0, step);
    const delta = (0.55 + 0.45 * base) * (shift * step + rounding) * clamp((peak - 2.5) / 10, 0, 1);
    return { nx, ny, delta, base };
  });
  const result = points.map((p, j) => {
    const { nx, ny, delta, base } = normals[j];
    const d = 0.58 * delta + 0.21 * (normals[(j + n - 1) % n].delta + normals[(j + 1) % n].delta);
    // The far (partly hidden) side of an oblique thumb meets the skin
    // higher up than the exposed edge. Mirror this arc for the other hand.
    const inset = base * radius * (0.07 * Math.abs(roll) - 0.085 * roll * (nx * cs + ny * sn));
    return { x: p.x + d * nx - inset * sn, y: p.y + d * ny + inset * cs };
  });
  return { angle, points: result, roll };
}

export function fitFolds(beds: Outline[], source: HTMLCanvasElement) {
  if (beds.length < 2) return beds;
  const ctx = source.getContext('2d')!;
  const side = Math.sign(center(beds[1].points).x - center(beds[0].points).x);
  return beds.map((o, i) => {
    const m = center(o.points);
    const pad = Math.ceil(Math.max(...o.points.map((p) => Math.hypot(p.x - m.x, p.y - m.y))) * 1.6) + 6;
    const origin = { x: Math.floor(m.x) - pad, y: Math.floor(m.y) - pad };
    const photo = ctx.getImageData(origin.x, origin.y, pad * 2, pad * 2);
    const roll = i === 0 ? side * clamp(Math.abs(Math.sin(o.angle)) * 1.28, 0, 1) : 0;
    return fitFold(o, photo, roll, origin);
  });
}
