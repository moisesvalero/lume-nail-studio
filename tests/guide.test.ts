import { it, expect } from 'vitest';
import { stability, framingHint } from '../src/lib/photo/guide';
import { checkPose } from '../src/lib/photo/pose';
const hand = Array.from({ length: 21 }, () => ({ x: 200, y: 300, z: 0 }));
hand[0].y = 460;
hand[5].x = 140;
hand[17] = { x: 270, y: 300, z: 65 };
for (const [i, x, y] of [
  [4, 60, 220],
  [8, 140, 110],
  [12, 180, 90],
  [16, 225, 110],
  [20, 280, 150],
]) {
  hand[i] = { x, y, z: 0 };
  hand[i - 2].y = y + 45;
}
it('accepts a relaxed hand with moderate tilt', () => {
  expect(checkPose([hand], 400, 500, 'Right')).toBe('');
});
it('requires three stable frames even on a slow phone and resets after motion', () => {
  const scan = stability();
  expect(scan(hand, 400, 0)).toBe(0);
  expect(scan(hand, 400, 1000)).toBeLessThan(1);
  expect(scan(hand, 400, 2000)).toBe(1);
  expect(
    scan(
      hand.map((p) => ({ ...p, x: p.x + 24 })),
      400,
      2100,
    ),
  ).toBe(0);
  expect(scan(undefined, 400, 2200)).toBe(0);
  expect(scan(hand, 400, 2500)).toBe(0);
  expect(scan(hand, 400, 5400)).toBe(0);
});

it('checks fingertip margins independently of the centre of the palm', () => {
  expect(framingHint(hand, 400, 500)).toBe('');
  const clipped = hand.map((p, i) => (i === 4 ? { ...p, x: 10 } : p));
  expect(framingHint(clipped, 400, 500)).not.toBe('');
  expect(
    framingHint(
      hand.map((p) => ({ ...p, x: 400 - p.x })),
      400,
      500,
    ),
  ).toBe('');
});
