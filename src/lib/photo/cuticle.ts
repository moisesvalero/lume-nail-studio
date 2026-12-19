import { center, type Point } from './contour';

// Search the original photograph for one continuous proximal arc. A dark
// pixel is not enough: the colour must recover on the skin side or the
// plate must give way to a sustained change in chroma along adjacent rays.
export function cuticle(
  points: Point[],
  angle: number,
  r: number,
  channel: (x: number, y: number, chroma: boolean) => number,
  broad = false,
) {
  if (r < 8 || points.length < 12) return points;
  const m = center(points),
    cs = Math.cos(angle),
    sn = Math.sin(angle);
  const arc = points
    .map((p, i) => {
      const x = p.x - m.x,
        y = p.y - m.y;
      const u = (x * cs + y * sn) / r,
        v = (y * cs - x * sn) / r;
      return { p, i, u, v };
    })
    .filter(({ v }) => v > 0.04)
    .sort((a, b) => a.u - b.u);
  if (arc.length < 5) return points;
  const scores = arc.map(({ p, u, v }) => {
    const d = Math.hypot(u, v);
    const nx = (u * cs - v * sn) / d,
      ny = (u * sn + v * cs) / d;
    function at(t: number, chroma = false) {
      const x = p.x + r * nx * t,
        y = p.y + r * ny * t;
      return (
        (channel(x, y, chroma) * 2 +
          channel(x - ny * r * 0.09, y + nx * r * 0.09, chroma) +
          channel(x + ny * r * 0.09, y - nx * r * 0.09, chroma)) /
        4
      );
    }
    return Array.from({ length: 17 }, (_, j) => {
      const t = (j - 5) * 0.045;
      const spread = broad ? 0.22 : 0.15;
      const inner = at(t - spread),
        outer = at(t + spread),
        val = at(t);
      if (Math.abs(inner - outer) > 65 || outer < 20) return -20;
      const ridge = Math.max(0, Math.min(inner - val, outer - val));
      const pale = Math.max(0, Math.min(val - inner, val - outer));
      const tissue = Math.max(0, at(t - 0.12, true) - at(t + 0.12, true));
      const response = broad ? ridge + 1.4 * pale + 1.1 * tissue : ridge + 0.75 * pale + 0.75 * tissue;
      return Math.min(24, response) - Math.abs(t) * (broad ? 6 : 12);
    });
  });
  const track: number[][] = [];
  let cost = scores[0];
  for (let i = 1; i < arc.length; i++) {
    const prev = cost;
    track[i] = [];
    cost = scores[i].map((s, k) => {
      let best = -Infinity;
      for (let h = Math.max(0, k - 4); h <= Math.min(16, k + 4); h++) {
        const q = prev[h] - (broad ? 0.25 : 0.63) * (h - k) ** 2;
        if (q > best) {
          best = q;
          track[i][k] = h;
        }
      }
      return s + best;
    });
  }
  let k = cost.indexOf(Math.max(...cost)),
    support = 0;
  const shifts: number[] = [];
  for (let i = arc.length - 1; i >= 0; i--) {
    if (scores[i][k] > 3) support++;
    shifts[i] = (k - 5) * 0.045;
    if (i) k = track[i][k];
  }
  if (support < arc.length * 0.55) return points;
  const out = points.slice();
  arc.forEach(({ p, i, u, v }, j) => {
    const delta = 0.52 * shifts[j] + 0.24 * (shifts[j - 1] ?? 0) + 0.24 * (shifts[j + 1] ?? 0);
    // Taper into the untouched sidewall and limit transverse growth.
    const blend = Math.min(1, (j + 0.35) * 0.59, (arc.length - j - 0.65) * 0.59);
    const t =
      (blend * Math.max(-0.12, Math.min(0.32, delta + (broad ? 0.04 : 0))) * Math.min(1, v * 1.6)) /
      Math.hypot(u, v);
    out[i] = { x: p.x + (p.x - m.x) * t, y: p.y + (p.y - m.y) * t };
  });
  return out;
}
