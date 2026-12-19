import { expect, it } from 'vitest';
import { followMask } from '../src/lib/photo/seam';
import { oval } from '../src/lib/photo/contour';
const centre = { x: 64, y: 64 };
const prior = oval(64, 64, 12).points;
it('retains the original bed for an incomplete mask and isolated glare', () => {
  const mask = new Float32Array(128 * 128);
  mask.fill(1, 64 * 128 + 60, 64 * 128 + 80);
  expect(followMask(prior, centre, mask)).toBe(prior);
});
it('fits an asymmetric cuticle with a missing pixel without depending on the starting vertex', () => {
  const mask = new Float32Array(128 * 128);
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 128; x++) {
      if (((x - 64) / 12) ** 2 + ((y - 64) / (y > 64 ? 14 : 18)) ** 2 <= 1) mask[y * 128 + x] = 1;
    }
  mask[77 * 128 + 64] = 0;
  const seam = followMask(prior, centre, mask);
  expect(seam[4].y).toBeLessThan(prior[4].y - 1);
  const rotated = followMask([...prior.slice(5), ...prior.slice(0, 5)], centre, mask);
  expect(rotated[15].y).toBeCloseTo(seam[4].y);
});
