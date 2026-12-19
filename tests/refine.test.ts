import { describe, expect, it } from 'vitest';
import { center, oval } from '../src/lib/photo/contour';
import { refine } from '../src/lib/photo/refine';

describe('second-pass nail fit', () => {
  const beds = [oval(60, 40, 10), oval(80, 40, 10)];
  it('keeps coarse contours for empty, tiny or oversized segments', () => {
    for (const value of [0, 1]) {
      const mask = new Float32Array(128 * 128).fill(value);
      expect(refine(beds, mask)).toEqual(beds);
    }
  });
  it('follows a shifted, slanted nail without changing other fingers', () => {
    const mask = new Float32Array(128 * 128);
    for (let j = -16; j <= 9; j++) {
      const left = Math.round(21 - 9 + 3 + j * 0.15);
      mask.fill(1, 128 * (32 + j) + left, 128 * (32 + j) + left + 18);
    }
    const [first, second] = refine(beds, mask);
    expect(center(first.points).x).toBeGreaterThan(61);
    expect(center(first.points).y).toBeLessThan(39);
    expect(first.angle).toBeLessThan(-0.04);
    expect(second).toBe(beds[1]);
    expect(beds[0].angle).toBe(0);
  });
});

it('accepts a compact, continuous short nail above the initial estimate', () => {
  const beds = [oval(60, 40, 10), oval(80, 40, 10)];
  const mask = new Float32Array(128 * 128);
  for (let j = -22; j < -5; j++) {
    const row = (32 + j) * 128 + 63;
    mask.fill(1, row - 5, row + 6);
  }
  const corrected = refine(beds, mask);
  expect(corrected[0]).toBe(beds[0]);
  expect(center(corrected[1].points).y).toBeLessThan(30);
  expect(corrected[1].points[4].y).toBeLessThan(40);
});

it('does not bridge separated reflections into a false nail', () => {
  const beds = [oval(60, 40, 10), oval(80, 40, 10)];
  const mask = new Float32Array(128 * 128);
  for (let j = -12; j < 12; j++) {
    const row = (32 + j) * 128 + 63;
    mask.fill(1, row - 10, row - 4);
    mask.fill(1, row + 4, row + 10);
  }
  expect(refine(beds, mask)[1]).toBe(beds[1]);
});

it('bounds estimated cuticles using the last finger joint and preserves the tip', () => {
  const nail = oval(50, 50, 12);
  const hand = Array.from({ length: 21 }, () => ({ x: 50, y: 45 }));
  hand[3] = { x: 50, y: 75 };
  const [fitted] = refine([nail], new Float32Array(128 * 128), hand);
  expect(fitted.points[4].y).toBeLessThan(nail.points[4].y);
  expect(fitted.points[12]).toEqual(nail.points[12]);
  expect(refine([nail], new Float32Array(128 * 128), [])[0]).toBe(nail);
});

it('accepts a wide continuous plate but rejects a blob spanning both tile borders', () => {
  const bed = oval(60, 40, 10);
  const mask = new Float32Array(128 * 128);
  for (let j = -14; j <= 17; j++) {
    const row = (32 + j) * 128 + 21;
    mask.fill(1, row - 12, row + 19);
  }
  const [broad] = refine([bed], mask);
  expect(center(broad.points).x).toBeGreaterThan(62);
  expect(broad.points[0].x - broad.points[8].x).toBeGreaterThan(29);
  for (let j = -14; j <= 17; j++) {
    const row = (32 + j) * 128 + 21;
    mask.fill(1, row - 19, row + 19);
  }
  expect(refine([bed], mask)[0]).toBe(bed);
});

it('changes fitted width smoothly across broad nail masks', () => {
  const bed = oval(60, 40, 10);
  const widths = [27, 28, 29, 30, 31].map((width) => {
    const mask = new Float32Array(128 * 128);
    for (let j = -14; j <= 17; j++) {
      const start = (32 + j) * 128 + 21 - Math.floor(width / 2);
      mask.fill(1, start, start + width);
    }
    const [fit] = refine([bed], mask);
    expect(fit).not.toBe(bed);
    return fit.points[0].x - fit.points[8].x;
  });
  for (let i = 1; i < widths.length; i++) {
    expect(widths[i] - widths[i - 1]).toBeGreaterThanOrEqual(0);
    expect(widths[i] - widths[i - 1]).toBeLessThanOrEqual(1.01);
  }
});

it('uses the spare crop only for a missed thumb projecting toward the camera', () => {
  const hand = Array.from({ length: 21 }, () => ({ x: 60, y: 40, z: 0 }));
  hand[3] = { x: 60, y: 80, z: 18 };
  const beds = Array.from({ length: 5 }, () => ({ ...oval(60, 40, 10), estimated: true }));
  const mask = new Float32Array(128 * 128);
  for (let y = 86; y <= 105; y++) mask.fill(1, y * 128 + 99, y * 128 + 111);
  const detailed = refine(beds, mask, hand);
  expect(detailed).toHaveLength(5);
  expect(detailed[0].points[0].x - detailed[0].points[8].x).toBeGreaterThan(26);
  expect(detailed.slice(1)).toEqual(beds.slice(1));
  hand[3].z = 0;
  expect(refine(beds, mask, hand)[0].estimated).toBe(true);
  hand[3].z = 18;
  beds[0].estimated = false;
  expect(refine(beds, mask, hand)[0].points[0].x).toBe(70);
});
