import { it, expect } from 'vitest';
import { oval } from '../src/lib/photo/contour';
import { cuticle } from '../src/lib/photo/cuticle';
const { points } = oval(50, 50, 20);
it('keeps low confidence folds and small crops intact', () => {
  expect(cuticle(points, 0, 20, () => 150)).toBe(points);
  expect(cuticle(points, 0, 6, () => 150)).toBe(points);
});
it('follows a continuous dark proximal groove without moving the tip', () => {
  const arc = cuticle(points, 0, 20, (x, y, chroma) => {
    if (chroma) return 0;
    const r = Math.hypot(x - 50, (y - 50) / 1.45);
    return 170 - 60 * Math.exp(-((r - 23) ** 2) / 2);
  });
  expect(arc[4].y).toBeGreaterThan(points[4].y);
  expect(arc[12]).toEqual(points[12]);
});
