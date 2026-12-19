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

it('builds up gel gradually from the cuticle for every extension length', () => {
  for (const length of [0, 1, 2]) {
    const mesh = shell(gel(nail, { ...initial, length }))!;
    const ridge = mesh.clearance.flatMap((gap, i) =>
      Math.abs(mesh.profile[i * 2]) < 0.001 && mesh.profile[i * 2 + 1] > 0.8 && gap < 0.2
        ? [mesh.position[i * 3 + 2]]
        : [],
    );
    expect(ridge.length).toBeGreaterThan(5);
    for (let i = 1; i < ridge.length; i++) expect(ridge[i]).toBeLessThan(ridge[i - 1]);
  }
});

it('trims the finger pad only on the lit side of a rotated thumb', () => {
  for (const roll of [-1, 1]) {
    const data = flat.slice();
    for (let y = 0; y < 100; y++)
      for (let x = 0; x < 100; x++)
        if ((x - 50) * roll > 7) data.fill(240, (y * 100 + x) * 4, (y * 100 + x) * 4 + 3);
    const fitted = fitFold(nail, image(data), roll);
    const pad = roll > 0 ? 0 : 8;
    expect((nail.points[pad].x - fitted.points[pad].x) * roll).toBeGreaterThan(6);
    const farShift = (nail.points[8 - pad].x - fitted.points[8 - pad].x) * roll;
    expect(farShift).toBeGreaterThan(0);
    expect(farShift).toBeLessThan(4);
    expect(fitFold(nail, image(data), 0).points).toEqual(nail.points);
  }
});

it('rotates a diagonal thumbnail as a whole and ignores a single row of glare', () => {
  for (const roll of [-1, 1]) {
    const data = flat.slice();
    data.fill(255, 400 * 50 + 4 * 35, 400 * 50 + 4 * 65);
    const plain = fitFold(nail, image(flat), roll);
    expect(fitFold(nail, image(data), roll).angle).toBe(plain.angle);
    for (let y = 0; y < 100; y++)
      for (let x = 0; x < 100; x++)
        if ((x - 50) * roll > 3 + (y - 50) * 0.32)
          data.fill(241, (y * 100 + x) * 4, (y * 100 + x) * 4 + 3);
    const fitted = fitFold(nail, image(data), roll);
    expect(fitted.angle * roll).toBeLessThan(-0.04);
    expect(Math.abs(fitted.angle)).toBeLessThan(0.25);
    for (const shape of [0, 1, 2, 3]) {
      const extension = gel(fitted, { ...initial, shape });
      expect(shell(extension)!.position.every(Number.isFinite)).toBe(true);
    }
  }
});

it('covers a pale crescent without following a lone dark stripe past the root', () => {
  const gradient = flat.slice();
  gradient.fill(70, 400 * 75);
  const fitted = fitFold(nail, image(gradient));
  const root = nail.points[4].y;
  expect(fitted.points[4].y).toBeGreaterThan(root + 0.6);
  expect(fitted.points[4].y).toBeLessThan(77);
  expect(fitted.points[12]).toEqual(nail.points[12]);
  const stripe = flat.slice();
  stripe.fill(70, 400 * 77, 400 * 78);
  expect(fitFold(nail, image(stripe)).points[4].y).toBeLessThan(fitted.points[4].y);
});

it('protects measured contours when a partly turned thumb has a bright pad', () => {
  const data = flat.slice();
  for (let y = 0; y < 100; y++) data.fill(220, y * 400 + 224, y * 400 + 300);
  const detected = fitFold(nail, image(data), 0.4);
  const inferred = fitFold({ ...nail, estimated: true }, image(data), 0.4);
  expect(inferred.points[0].x).toBeLessThan(detected.points[0].x - 5);
  expect(inferred.angle).toBe(detected.angle);
  expect(fitFold({ ...nail, estimated: true }, image(flat), 0.4)).toEqual(
    fitFold(nail, image(flat), 0.4),
  );
});

it('follows existing polish on one side without widening the opposite wall', () => {
  for (const sign of [-1, 1]) {
    const data = flat.slice();
    for (let y = 0; y < 100; y++)
      for (let x = 0; x < 100; x++) {
        const u = (x - 50) * sign;
        if (u >= 1 && u < 20) data[(y * 100 + x) * 4 + 2] += 16;
      }
    const fitted = fitFold(nail, image(data));
    const wall = sign > 0 ? 0 : 8;
    expect((fitted.points[wall].x - nail.points[wall].x) * sign).toBeGreaterThan(2);
    expect(fitted.points[8 - wall].x).toBeCloseTo(nail.points[8 - wall].x);
  }
});

it('recovers the end of a thumbnail only with support across the tip', () => {
  const bed = oval(50, 56, 12);
  const plain = fitFold(bed, image(flat), 0.5);
  const data = flat.slice();
  for (let y = 0; y < 26; y++) data.fill(20, y * 400 + 196, y * 400 + 204);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  expect(fitFold(bed, image(data), 0.5).points).toEqual(plain.points);
  data.fill(20, 0, 400 * 26);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  const fitted = fitFold(bed, image(data), 0.5);
  expect(fitted.points[12].y).toBeLessThan(plain.points[12].y - 6);
  expect(fitted.points[4]).toEqual(plain.points[4]);
  expect(fitFold(bed, image(data), 0).points).toEqual(bed.points);
});

it('aligns a broad thumb with a sloping visible edge, but ignores a flat frame', () => {
  const thumb = { ...nail, wideContext: true };
  expect(fitFold(thumb, image(flat), 0.8).angle).toBe(0);
  for (const sign of [-1, 1]) {
    const data = flat.slice();
    for (let x = 0; x < 100; x++)
      for (let y = 0; y < 100; y++) {
        const i = (y * 100 + x) * 4;
        if (y < 26 + sign * 0.3 * (x - 50)) data.fill(30, i, i + 3);
      }
    const result = fitFold(thumb, image(data), sign * 0.8);
    expect(result.angle * sign).toBeGreaterThan(0.18);
    expect(result.angle * sign).toBeLessThan(0.44);
  }
});

it('ignores a sloping stripe that returns to the original tone', () => {
  const data = flat.slice();
  for (let x = 0; x < 100; x++)
    for (let y = 0; y < 100; y++) {
      const i = (y * 100 + x) * 4;
      if (Math.abs(y - 21 - 0.3 * (x - 50)) < 2.5) data.fill(30, i, i + 3);
    }
  expect(fitFold({ ...nail, wideContext: true }, image(data), 0.8).angle).toBe(0);
});

it('projects less width at the root of a profile without moving the tip', () => {
  const front = gel({ ...nail, roll: -0.85, foreshorten: 0.58 }, initial);
  const side = gel({ ...nail, profile: true, roll: -0.85, foreshorten: 0.58 }, initial);
  const spread = (g: typeof front) =>
    Math.max(...g.path.map((p) => p.x)) - Math.min(...g.path.map((p) => p.x));
  expect(spread(side)).toBeLessThan(spread(front));
  expect(side.tip).toEqual(front.tip);
  expect(shell(side)?.position.every(Number.isFinite)).toBe(true);
});
