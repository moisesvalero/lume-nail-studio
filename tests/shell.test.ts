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

it('narrows only the projected tip of a rotated thumb', () => {
  const outline = oval(100, 110, 18);
  const nail = { ...initial, shape: 1, length: 2 };
  const front = gel(outline, nail);
  for (const roll of [-1, 1]) {
    const tilted = gel({ ...outline, roll }, nail);
    expect(tilted.path.slice(49)).toEqual(front.path.slice(49));
    expect(tilted.root).toEqual(front.root);
    expect(tilted.length).toBeLessThan(front.length);
    const span = (g: typeof front) =>
      Math.hypot(g.path[36].x - g.path[12].x, g.path[36].y - g.path[12].y);
    expect(span(tilted)).toBeLessThan(span(front));
    expect(shell(tilted)!.position.every(Number.isFinite)).toBe(true);
  }
});

it('keeps projected thumb contours inside the rendered layer for both hands', () => {
  for (const roll of [-1, 1]) {
    const outline = { ...oval(100, 110, 18), roll, foreshorten: 1 };
    for (const shape of [0, 1, 2, 3]) {
      const root = gel(outline, { ...initial, shape, length: 0 }).root;
      for (const length of [0, 1, 2]) {
        const g = gel(outline, { ...initial, shape, length });
        expect(g.root).toEqual(root);
        expect(g.path.every((p) => Math.abs(p.x - g.tip.x) <= g.width / 2 + 1e-6)).toBe(true);
        const mesh = shell(g)!;
        expect(mesh.position.every(Number.isFinite)).toBe(true);
        expect(mesh.uv.every((v) => v >= -0.01 && v <= 1.01)).toBe(true);
      }
    }
  }
});
