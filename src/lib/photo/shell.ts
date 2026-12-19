import type { gel } from './gel';

type Shape = ReturnType<typeof gel>;

// Cross sections of the same quadratic contour used for picking and editing.
export function shell(g: Shape) {
  const cs = Math.cos(g.angle),
    sn = Math.sin(g.angle);
  const local = g.path.map((p) => {
    const x = p.x - g.tip.x,
      y = p.y - g.tip.y;
    return { x: (x * cs + y * sn) / g.width, y: (y * cs - x * sn) / g.length };
  });
  const border = local.flatMap((b, i) => {
    const a = local[(i + local.length - 1) % local.length],
      c = local[(i + 1) % local.length];
    return Array.from({ length: 6 }, (_, j) => {
      const t = j / 6,
        l = (1 - t) ** 2 / 2,
        r = (t * t) / 2;
      return { x: a.x * l + b.x * (1 - l - r) + c.x * r, y: a.y * l + b.y * (1 - l - r) + c.y * r };
    });
  });
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = [],
    profile: number[] = [],
    clearance: number[] = [];
  const height = g.length / g.width,
    cols = 32,
    rows = 72;
  const top = Math.min(...border.map((p) => p.y)),
    bottom = Math.max(...border.map((p) => p.y));
  // Sample the proximal curve in physical nail-width units. Distance to the
  // curve, unlike texture V, also follows the two corners of the cuticle.
  // Measure to the whole edge, not just its vertices. This prevents a
  // scalloped transition even when only a few handles describe the base.
  const fold = border.flatMap((p, i) => {
    const q = border[(i + 1) % border.length];
    if (Math.max(p.y, q.y) < bottom - 0.84 / height) return [];
    const dx = q.x - p.x,
      dy = (q.y - p.y) * height;
    return [{ x: p.x, y: p.y * height, dx, dy, inv: 1 / Math.max(1e-12, dx * dx + dy * dy) }];
  });
  for (let j = 0; j <= rows; j++) {
    const v = top + (bottom - top) * (0.0001 + (0.9998 * (1 - Math.cos((Math.PI * j) / rows))) / 2);
    let left = Infinity,
      right = -Infinity;
    for (let k = 0; k < border.length; k++) {
      const a = border[k],
        b = border[(k + 1) % border.length];
      if (a.y > v === b.y > v) continue;
      const x = a.x + ((b.x - a.x) * (v - a.y)) / (b.y - a.y);
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
    if (!Number.isFinite(left)) return;
    for (let i = 0; i <= cols; i++) {
      const u = -Math.cos((Math.PI * i) / cols),
        x = left + ((right - left) * (u + 1)) / 2;
      // C-curve, off-centre apex and a thin bevel at the cuticle and free edge.
      // Oblique view of the thumb shifts the apex away from the hidden sidewall.
      const roll = g.roll ?? 0;
      const arch =
        0.185 * (1 - 3.4 * x * x - 1.6 * x ** 4) * (1 - 0.18 * Math.abs(roll)) -
        0.155 * roll * x * (1 - 0.55 * v ** 4);
      const apex = 0.115 - 0.31 * (v - 0.56) ** 2;
      const bevel = 0.028 * u ** 12 + 0.025 * v ** 14 + 0.02 * (1 - v) ** 22;
      let d2 = 0.24 ** 2;
      if ((bottom - v) * height < 0.78) {
        for (const p of fold) {
          const a = x - p.x,
            b = v * height - p.y;
          const t = Math.max(0, Math.min(1, (a * p.dx + b * p.dy) * p.inv));
          d2 = Math.min(d2, (a - t * p.dx) ** 2 + (b - t * p.dy) ** 2);
        }
      }
      const d = Math.sqrt(d2);
      clearance.push(d);
      const taper =
        0.012 * Math.exp(-d * 18) * Math.min(1, Math.max(0, (0.78 - (bottom - v) * height) / 0.25));
      // Feather the added gel into the natural plate along the actual fold.
      // Keep the transverse curvature of the nail and the free edge intact.
      const t = Math.min(1, d / 0.22);
      const blend = t * t * (3 - 2 * t);
      const proximal = Math.min(1, Math.max(0, (0.72 - (bottom - v) * height) / 0.28));
      const thickness = apex * (1 - 0.32 * proximal * (1 - blend));
      position.push(x, -height * v, arch + thickness - bevel - taper);
      uv.push(0.5 + (left + right) / 2 + (Math.asin(u) * (right - left)) / Math.PI, v);
      profile.push(u, v);
      if (i && j) {
        const d = j * (cols + 1) + i,
          a = d - cols - 2;
        index.push(a, d - 1, d, a, d, a + 1);
      }
    }
  }
  return { position, uv, index, profile, height, clearance };
}
