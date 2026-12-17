import { center, type Outline, type Point } from './contour';
import type { Nail } from '../options';

export function gel(outline: Outline, nail: Nail) {
  const { points, angle } = outline,
    m = center(points),
    cs = Math.cos(angle),
    sn = Math.sin(angle);
  const local = points.map((p) => ({
    x: (p.x - m.x) * cs + (p.y - m.y) * sn,
    y: (p.y - m.y) * cs - (p.x - m.x) * sn,
  }));
  const xs = local.map((p) => p.x),
    ys = local.map((p) => p.y);
  const left = Math.min(...xs),
    right = Math.max(...xs),
    base = Math.max(...ys),
    edge = Math.min(...ys);
  const w = right - left,
    h = base - edge,
    r = w * 0.514,
    cx = (left + right) / 2;
  if (w < 1 || h < 1) return { path: points, tip: m, root: m, width: 0, length: 0, angle };
  const extra =
    (1 - 0.15 * Math.abs(outline.roll ?? 0)) * Math.min(w, h * 1.35) * [0.32, 0.81, 1.38][nail.length];
  const tip = edge - extra,
    length = base - tip;
  function world(x: number, y: number): Point {
    return { x: m.x + x * cs - y * sn, y: m.y + x * sn + y * cs };
  }
  const path: Point[] = [];
  // Follow the measured cuticle. The free edge grows independently of the nail bed.
  const start = edge + Math.min(h * 0.45, r * 0.8);
  const add = (u: number, v: number) => path.push(world(cx + u * r, tip + v * (start - tip)));
  for (let j = 0; j <= 48; j++) {
    const u = j / 24 - 1,
      z = Math.abs(u);
    const profile = [
      0.91 * (1 - Math.sqrt(Math.max(0, 1 - z ** 1.66))) + 0.09 * z ** 5,
      0.022 * z ** 2 + 0.065 * z ** 18 + 0.913 * z ** 95,
      Math.min(0.86, r / (start - tip)) * (1 - Math.sqrt(Math.max(0, 1 - z * z))) +
        (1 - Math.min(0.86, r / (start - tip))) * z ** 26,
      0.025 * z * z + 0.975 * Math.max(0, (z - 0.61) / 0.39),
    ][nail.shape];
    add(u, profile);
  }
  for (const p of local
    .filter((p) => p.y > start)
    .sort((a, b) => Math.atan2(a.y - start, a.x - cx) - Math.atan2(b.y - start, b.x - cx))) {
    path.push(world(p.x, p.y));
  }
  return {
    path,
    tip: world(cx, tip),
    root: world(cx, base),
    width: 2 * r,
    length,
    angle,
    roll: outline.roll,
  };
}
