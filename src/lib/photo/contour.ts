export type Point = { x: number; y: number };
export type Outline = {
  points: Point[];
  angle: number;
  roll?: number;
  estimated?: boolean;
  wideContext?: boolean;
  profile?: boolean;
  hidden?: boolean;
  foreshorten?: number;
};
const tau = 2 * Math.PI;
const count = 16;
export function center(points: Point[]) {
  return {
    x: points.reduce((s, p) => s + p.x, 0) / points.length,
    y: points.reduce((s, p) => s + p.y, 0) / points.length,
  };
}
export function oval(x: number, y: number, r: number): Outline {
  return {
    angle: 0,
    points: Array.from({ length: count }, (_, i) => ({
      x: x + r * Math.cos((i * tau) / count),
      y: y + r * 1.45 * Math.sin((i * tau) / count),
    })),
  };
}
export function trace(points: Point[]) {
  const point = (i: number) => points[i % points.length];
  const line = new Path2D();
  for (let i = 0; i < points.length; i++) {
    const a = point(i),
      b = point(i + 1),
      c = point(i + 2);
    if (!i) line.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
    line.quadraticCurveTo(b.x, b.y, (b.x + c.x) / 2, (b.y + c.y) / 2);
  }
  line.closePath();
  return line;
}
export function detect(prob: Float32Array, w: number, h: number, limit = 5) {
  const n = 128,
    used = new Uint8Array(n * n);
  const found: (Outline & { area: number })[] = [];
  for (let i = 0; i < prob.length; i++) {
    if (used[i] || prob[i] < 0.5) continue;
    const queue = [i];
    used[i] = 1;
    for (const p of queue) {
      for (const next of [p - n, p + n, p - 1, p + 1]) {
        if (used[next] || !(prob[next] >= 0.5) || Math.abs((next % n) - (p % n)) > 1) continue;
        used[next] = 1;
        queue.push(next);
      }
    }
    if (queue.length < 11 || queue.length > n * n * 0.25) continue;
    const pixels = queue.map((p) => ({ x: (p % n) + 0.5, y: Math.floor(p / n) + 0.5 }));
    const mid = center(pixels);
    let xx = 0,
      xy = 0,
      yy = 0;
    for (const p of pixels) {
      const x = ((p.x - mid.x) * w) / n,
        y = ((p.y - mid.y) * h) / n;
      xx += x * x;
      xy += x * y;
      yy += y * y;
    }
    // Principal axis points towards the top of an upright photograph.
    const angle = Math.atan2(-2 * xy, yy - xx) / 2;
    const points = Array.from({ length: count }, (_, k) => {
      const dx = Math.cos((tau * k) / count),
        dy = Math.sin((tau * k) / count);
      let radius = 0.25;
      for (; radius < n; radius += 0.15) {
        const x = Math.floor(mid.x + dx * radius),
          y = Math.floor(mid.y + dy * radius);
        if (x < 0 || y < 0 || x >= n || y >= n || prob[y * n + x] < 0.5) break;
      }
      return { x: ((mid.x + dx * radius) * w) / n, y: ((mid.y + dy * radius) * h) / n };
    });
    found.push({ points, angle, area: queue.length });
  }
  return found
    .sort((a, b) => b.area - a.area)
    .slice(0, limit)
    .sort((a, b) => center(a.points).x - center(b.points).x);
}
