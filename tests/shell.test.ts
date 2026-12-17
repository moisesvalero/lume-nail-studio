import { expect, it } from 'vitest';
import { shell } from '../src/lib/photo/shell';
import { gel } from '../src/lib/photo/gel';
import { oval } from '../src/lib/photo/contour';
import { initial } from '../src/lib/options';

it('builds a convex indexed nail for every length and shape without moving the bed', () => {
  const outline = oval(100, 110, 18);
  const original = structuredClone(outline);
  for (const shape of [0, 1, 2, 3])
    for (const length of [0, 1, 2]) {
      const g = gel(outline, { ...initial, shape, length });
      const mesh = shell(g)!;
      expect(mesh.position.every(Number.isFinite)).toBe(true);
      expect(mesh.index.every((i) => i >= 0 && i < mesh.position.length / 3)).toBe(true);
      expect(mesh.uv.every((v) => v >= -0.01 && v <= 1.01)).toBe(true);
      const mid = (mesh.position.length - 3) / 2;
      expect(mesh.position[mid + 2]).toBeGreaterThan(mesh.position[mid + 2 - 16 * 3] + 0.12);
    }
  expect(outline).toEqual(original);
});
