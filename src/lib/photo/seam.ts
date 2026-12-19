import type { Point } from './contour';

// Closed active contour in atlas coordinates. Score an entire ring of
// boundaries together so a glint or a stray mask pixel cannot pull one
// vertex away from the adjacent side wall.
export function followMask(prior: Point[], centre: Point, mask: Float32Array) {
  const n = prior.length,
    steps = 13,
    mid = 6;
  if (n < 8) return prior;
  function sample(x: number, y: number) {
    const u = Math.floor(x - 0.5),
      v = Math.floor(y - 0.5),
      a = x - 0.5 - u,
      b = y - 0.5 - v;
    if (u < 0 || u >= 127 || v < 0 || v >= 127) return 0;
    const i = u + v * 128;
    return (
      (mask[i] * (1 - a) + mask[i + 1] * a) * (1 - b) + (mask[i + 128] * (1 - a) + mask[i + 129] * a) * b
    );
  }
  const candidates = prior.map((p) => {
    const dx = p.x - centre.x,
      dy = p.y - centre.y;
    return Array.from({ length: steps }, (_, k) => {
      const d = (k - mid) * 0.045;
      const at = (t: number) => sample(p.x + dx * (d + t), p.y + dy * (d + t));
      // Keep a small allowance for the smoothing of the quadratic path.
      const inside = (at(-0.06) + at(-0.17)) / 2,
        outside = (at(0.06) + at(0.15)) / 2;
      const cost = 1 - inside + outside + 5 * d * d;
      return { cost, edge: inside - outside, x: p.x + dx * d, y: p.y + dy * d };
    });
  });
  // Enumerate all possible starting radii. Score the closure as well
  // as the other edges, so a single confident pixel never fixes the seam.
  const back = new Uint8Array(n * steps),
    path = new Uint8Array(n);
  let best = Infinity;
  for (let seed = 0; seed < steps; seed++) {
    let previous = new Float64Array(steps).fill(Infinity);
    previous[seed] = 0;
    const scratch = new Float64Array(steps);
    let next = scratch;
    for (let j = 1; j <= n; j++) {
      next.fill(Infinity);
      const row = candidates[j % n];
      for (let k = 0; k < steps; k++) {
        for (let h = Math.max(0, k - 4); h <= Math.min(steps - 1, k + 4); h++) {
          const cost = previous[h] + row[k].cost + 0.032 * (h - k) ** 2;
          if (cost < next[k]) {
            next[k] = cost;
            back[(j - 1) * steps + k] = h;
          }
        }
      }
      const swap = previous;
      previous = next;
      next = swap;
    }
    if (previous[seed] < best) {
      best = previous[seed];
      let k = seed;
      for (let j = n - 1; j >= 0; j--) {
        k = back[j * steps + k];
        path[j] = k;
      }
    }
  }
  const result = prior.slice();
  let support = 0;
  for (let i = 0; i < n; i++) {
    const p = candidates[i][path[i]];
    if (p.edge > 0.42) support++;
    // Preserve the measured width when the network is uncertain.
    const blend = 0.82 * Math.min(1, Math.max(0, (p.edge - 0.16) * 1.8));
    result[i] = {
      x: prior[i].x + (p.x - prior[i].x) * blend,
      y: prior[i].y + (p.y - prior[i].y) * blend,
    };
  }
  return support >= n * 0.7 ? result : prior;
}
