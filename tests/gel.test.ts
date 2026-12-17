import { describe, it, expect } from 'vitest';
import { initial } from '../src/lib/options';
import { gel } from '../src/lib/photo/gel';
import { oval, center } from '../src/lib/photo/contour';
import { checkPose, fitBeds } from '../src/lib/photo/pose';

const palm = Array.from({ length: 21 }, () => ({ x: 200, y: 300, z: 0 }));
palm[0].y = 460;
palm[5].x = 140;
palm[17].x = 270;
for (const [i, x, y] of [
  [4, 60, 220],
  [8, 140, 110],
  [12, 180, 90],
  [16, 225, 110],
  [20, 280, 150],
]) {
  palm[i] = { x, y, z: 0 };
  palm[i - 1] = { x, y: y + 30, z: 0 };
  palm[i - 2] = { x, y: y + 80, z: 0 };
}
describe('Foto desde arriba', () => {
  it('exige una mano abierta con margen y profundidad coherente', () => {
    expect(checkPose([palm], 400, 500, 'Right')).toBe('');
    expect(checkPose([palm], 400, 500, 'Left')).not.toBe('');
    expect(checkPose([palm.map((p) => ({ ...p, x: 400 - p.x }))], 400, 500, 'Left')).toBe('');
    expect(checkPose([], 400, 500, 'Right')).not.toBe('');
    expect(checkPose([palm, palm], 400, 500, 'Right')).not.toBe('');
    for (const [index, patch] of [
      [8, { y: 220 }],
      [17, { z: 100 }],
      [12, { y: 10 }],
      [0, { y: 100 }],
      [8, { x: 180, y: 90 }],
    ] as const) {
      const pose = palm.map((p, i) => (i === index ? { ...p, ...patch } : p));
      expect(checkPose([pose], 400, 500, 'Right')).not.toBe('');
    }
  });
  it('descarta falsos positivos y ajusta solo una base por dedo', () => {
    const { beds, matched } = fitBeds(palm, [oval(180, 93, 9), oval(180, 96, 10), oval(300, 360, 10)]);
    expect(matched).toBe(1);
    expect(beds).toHaveLength(5);
    expect(center(beds[2].points).y).toBeLessThan(110);
  });
  it('mantiene la raíz y proyecta las cuatro formas en tres largos', () => {
    const base = oval(100, 100, 10);
    const shapes = new Set<string>();
    for (let shape = 0; shape < 4; shape++) {
      const [s, m, l] = [0, 1, 2].map((length) => gel(base, { ...initial, shape, length }));
      expect(s.root).toEqual(l.root);
      expect(s.tip.y).toBeLessThan(85.5);
      expect(s.length).toBeLessThan(m.length);
      expect(m.length).toBeLessThan(l.length);
      shapes.add(JSON.stringify(l.path));
    }
    expect(shapes.size).toBe(4);
    expect(gel({ ...base, angle: Math.PI / 2 }, initial).tip.x).toBeGreaterThan(110);
  });
});
