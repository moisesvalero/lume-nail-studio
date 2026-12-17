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
