import { expect, it } from 'vitest';
import { fitFold } from '../src/lib/photo/fold';
import { oval } from '../src/lib/photo/contour';
import { shell } from '../src/lib/photo/shell';
import { gel } from '../src/lib/photo/gel';
import { initial } from '../src/lib/options';

const image = (data: Uint8ClampedArray) => ({ width: 100, height: 100, data }) as ImageData;
const flat = new Uint8ClampedArray(40000).fill(168);
const nail = oval(50, 50, 16);

it('leaves a flat nail unchanged and follows a visible crease only at the base', () => {
  expect(fitFold(nail, image(flat)).points).toEqual(nail.points);
  const data = flat.slice();
  data.fill(74, 400 * 74, 400 * 76);
  const next = fitFold(nail, image(data));
  expect(next.points[4].y).toBeGreaterThan(nail.points[4].y);
  expect(next.points[12]).toEqual(nail.points[12]);
  expect(next.points[4].y).toBeLessThan(77);
});
it('mirrors the thumb and keeps the selected length independent of the nail bed', () => {
  const left = fitFold(nail, image(flat), 1),
    right = fitFold(nail, image(flat), -1);
  expect(left.points[2].y).toBeCloseTo(right.points[6].y);
  expect(left.points[2].y).not.toEqual(right.points[2].y);
  for (const o of [left, right]) {
    const short = gel(o, { ...initial, length: 0 }),
      long = gel(o, { ...initial, length: 2 });
    expect(short.root).toEqual(long.root);
    expect(long.length).toBeGreaterThan(short.length);
    const mesh = shell(long)!;
    expect(mesh.clearance.length).toBe(mesh.position.length / 3);
    expect(Math.max(...mesh.clearance)).toBeGreaterThan(0.15);
    expect(Math.min(...mesh.clearance)).toBeLessThan(0.01);
  }
});

it('samples the same subpixel crease in a cropped patch and in the full photo', () => {
  const data = flat.slice();
  data.fill(78, 400 * 74, 400 * 76);
  const local = new Uint8ClampedArray(72 * 72 * 4);
  for (let y = 0; y < 72; y++)
    local.set(data.subarray((y + 11) * 400 + 48, (y + 11) * 400 + 48 + 288), y * 288);
  const patch = { width: 72, height: 72, data: local } as ImageData;
  const offsetNail = oval(49.65, 50.38, 16);
  const exact = fitFold(offsetNail, image(data));
  const cropped = fitFold(offsetNail, patch, 0, { x: 12, y: 11 });
  expect(cropped.points[4].y).toBeCloseTo(exact.points[4].y, 6);
  expect(cropped.points[4].y).toBeGreaterThan(offsetNail.points[4].y);
});

it('tapers the gel all along both corners of the nail fold', () => {
  const mesh = shell(gel(nail, initial))!;
  const edges = mesh.clearance.filter(
    (_, i) => Math.abs(mesh.profile[i * 2]) === 1 && mesh.profile[i * 2 + 1] > 0.86,
  );
  expect(edges.length).toBeGreaterThan(10);
  expect(Math.max(...edges)).toBeLessThan(0.00001);
});
