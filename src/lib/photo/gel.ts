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
  const projected = outline.foreshorten ?? 0;
  const requested =
    (1 - 0.15 * Math.abs(outline.roll ?? 0) + 0.32 * projected) *
    Math.min(w, h * 1.35) *
    [0.32, 0.81, 1.38][nail.length];
  // An existing long nail already contributes part of the desired length.
  // Never shorten the photographed plate or extrapolate from a foreshortened thumb.
  const allowance = Math.abs(outline.roll ?? 0) > 0.1 ? 1.83 : 1.4;
  const credit = projected > 0.8 ? 0 : Math.max(0, h - allowance * w);
  const clearance = nail.shape === 1 && nail.length === 0 ? 0.83 : 0.52;
  const extra = Math.max(requested * clearance, requested - credit);
  const tip = edge - extra,
    length = base - tip;
  function world(x: number, y: number): Point {
    return { x: m.x + x * cs - y * sn, y: m.y + x * sn + y * cs };
  }
  const path: Point[] = [];
  // Follow the measured cuticle. The free edge grows independently of the nail bed.
  const start = edge + Math.min(h * 0.45, r * 0.8);
  // Foreshorten the visible free edge on a rotated thumb. Keep both
  // junctions with the photographed nail fixed, even on long extensions.
  const roll = outline.roll ?? 0;
  // A steeply foreshortened plate exposes less of the pad-facing wall.
  // Taper both the bridge and tip, leaving the measured root untouched.
  function project(x: number, y: number) {
    const t = Math.max(0, Math.min(1, (edge + h * 0.65 - y) / (h * 0.63)));
    const narrowing = projected * t * t * (3 - 2 * t) * 0.34;
    // Looking across the arch exposes the near wall. Keep the centre
    // of the extension on the measured axis instead of sliding it off the pad.
    // A side view shows the thickness of the free edge and only a
    // sliver of the upper plate. The skin hides more of the root.
    if (outline.profile) {
      const cover = 0.17 + 0.24 * (1 - t);
      return world(x - cover * (x - cx + roll * r * 0.23), y);
    }
    const inset = narrowing * (x - cx + 0.28 * roll * r);
    return world(x - inset, y);
  }
  const add = (u: number, v: number) => {
    const taper = 1 - 0.13 * Math.abs(roll) * (1 - v);
    // The transverse arch projects as a sloping free edge in profile.
    // Fade to zero at both sidewall joins and at the central tip.
    const bevel = Math.max(0, roll * u) * r * (1 - v) ** 2 * (nail.shape === 1 ? 0.17 : 0.09);
    path.push(project(cx + u * r * taper, tip + v * (start - tip) + bevel));
  };
  for (let j = 0; j <= 48; j++) {
    const u = j / 24 - 1,
      z = Math.abs(u);
    const profile = [
      0.91 * (1 - Math.sqrt(Math.max(0, 1 - z ** 1.66))) + 0.09 * z ** 5,
      // The transverse arch of a square free edge depends on its width,
      // not on the selected extension length.
      Math.min(1, r / (start - tip)) * (0.105 * z ** 2 + 0.18 * z ** 10) +
        (1 - 0.285 * Math.min(1, r / (start - tip))) * z ** 54,
      Math.min(0.86, r / (start - tip)) * (1 - Math.sqrt(Math.max(0, 1 - z * z))) +
        (1 - Math.min(0.86, r / (start - tip))) * z ** 26,
      0.025 * z * z + 0.975 * Math.max(0, (z - 0.61) / 0.39),
    ][nail.shape];
    add(u, profile);
  }
  for (const p of local
    .filter((p) => p.y > start)
    .sort((a, b) => Math.atan2(a.y - start, a.x - cx) - Math.atan2(b.y - start, b.x - cx))) {
    path.push(project(p.x, p.y));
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
