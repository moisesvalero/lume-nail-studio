import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inferLight, makeRelighter, sample } from '../src/lib/photo/light';

const file = readFileSync('static/photo/gel-light-v1.bin');
const weights = new Float32Array(file.buffer, file.byteOffset, file.byteLength / 4);

describe('gel lighting', () => {
  it('rejects truncated or non-finite weights', () => {
    expect(() => makeRelighter(weights)).not.toThrow();
    expect(() => makeRelighter(weights.subarray(1))).toThrow();
    const corrupt = weights.slice();
    corrupt[4] = NaN;
    expect(() => makeRelighter(corrupt)).toThrow();
  });

  it('follows a reflected light moving across the nail', () => {
    function direction(x: number) {
      const patch = Float32Array.from(
        { length: 144 },
        (_, i) =>
          0.45 + 0.35 * Math.exp(-((((i % 12) - x) / 1.6) ** 2) - ((Math.floor(i / 12) - 6) / 3) ** 4),
      );
      return inferLight(weights, patch, 0)[0];
    }
    expect(direction(9)).toBeGreaterThan(direction(2) + 0.3);
  });

  it('interpolates independent channels up to the edge of the gel', () => {
    const field = Float32Array.from({ length: 48 * 64 * 3 }, (_, i) => i);
    expect(sample(field, -1, 0, 0)).toBe(0);
    expect(sample(field, 1, 1, 2)).toBe(field.length - 1);
    expect(sample(field, 0, 0.5, 1)).toBe((field.length - 1) / 2);
  });
});
