import { describe, expect, it } from 'vitest';
import { detect, center, oval } from '../src/lib/photo/contour';

describe('Contornos de Mi mano', () => {
  it('ignora ruido y conserva los cinco contornos mayores en orden horizontal', () => {
    const mask = new Float32Array(128 * 128);
    for (let i = 0; i < 6; i++)
      for (let y = 10; y < 18 + i; y++) mask.fill(0.8, y * 128 + i * 20, y * 128 + i * 20 + 7);
    mask[120] = 1;
    const nails = detect(mask, 1280, 640);
    expect(nails).toHaveLength(5);
    expect(center(nails[0].points).x).toBeCloseTo(235, -1);
    expect(center(nails[4].points).x).toBeCloseTo(1035, -1);
  });
  it('no une píxeles en bordes opuestos', () => {
    const mask = new Float32Array(128 * 128);
    for (let y = 30; y < 50; y++) {
      mask[y * 128] = 1;
      mask[y * 128 - 1] = 1;
    }
    expect(detect(mask, 640, 640)).toHaveLength(2);
  });
  it('permite empezar sin detecciones y situar una uña manualmente', () => {
    expect(detect(new Float32Array(128 * 128), 640, 480)).toEqual([]);
    const p = center(oval(50, 90, 20).points);
    expect(p.x).toBeCloseTo(50);
    expect(p.y).toBeCloseTo(90);
  });
});
