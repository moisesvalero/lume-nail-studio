import { center, type Outline } from './contour';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));
const cols = 48,
  rows = 64;
const encoderSize = 64 * 146 + 32 * 65 + 5 * 33;
const weightCount = encoderSize + 24 * 13 + 24 * 25 + 3 * 25;

// Linear layers and SiLU activation in the same order as scripts/train_gel.py.
// Reuse buffers for all samples; no per-pixel allocations.
function dense(
  weights: Float32Array,
  offset: number,
  input: Float32Array,
  out: Float32Array,
  activate = true,
) {
  const biases = offset + input.length * out.length;
  for (let j = 0; j < out.length; j++) {
    let value = weights[biases + j];
    for (let k = 0; k < input.length; k++) value += input[k] * weights[offset++];
    out[j] = activate ? value / (1 + Math.exp(-value)) : value;
  }
  return biases + out.length;
}

export function inferLight(weights: Float32Array, patch: Float32Array, angle: number) {
  const input = new Float32Array(145);
  const mean = patch.reduce((a, b) => a + b, 0) / 144;
  for (let i = 0; i < 144; i++) input[i] = (patch[i] - mean) * 4;
  input[144] = -0.36 * Math.cos(angle) - 0.23 * Math.sin(angle);
  const a = new Float32Array(64),
    b = new Float32Array(32),
    out = new Float32Array(5);
  const next = dense(weights, 0, input, a);
  dense(weights, dense(weights, next, a, b), b, out, false);
  return [
    clamp(out[0], -0.72, 0.72),
    clamp(out[1], -0.5, 0.38),
    clamp(0.2 + out[2] / 3, 0.08, 0.32),
    clamp(0.385 + out[3] / 1.4, 0.12, 0.65),
    clamp(out[4], -0.32, 0.32),
  ];
}

// The decoder never receives the catalogue texture. It generates light only.
function generate(weights: Float32Array, params: number[]) {
  const [x, y, , , slant] = params;
  const input = new Float32Array(12),
    a = new Float32Array(24),
    b = new Float32Array(24),
    out = new Float32Array(3);
  input.set(params);
  const map = new Float32Array(cols * rows * 3);
  for (let j = 0; j < rows; j++) {
    const v = (j * 2) / (rows - 1) - 1,
      t = v - y * 0.93;
    const axis = x * (0.88 - 0.36 * v * v) + slant * (v - y) * 0.53;
    input[6] = v;
    input[8] = t;
    input[11] = Math.abs(t);
    for (let i = 0; i < cols; i++) {
      const u = (i * 2) / (cols - 1) - 1,
        d = u - axis;
      input[5] = u;
      input[7] = d;
      input[9] = Math.abs(u);
      input[10] = Math.abs(d);
      const next = dense(weights, encoderSize, input, a);
      dense(weights, dense(weights, next, a, b), b, out, false);
      const idx = 3 * (j * cols + i);
      map[idx] = clamp(out[0], 0.48, 1.18);
      map[idx + 1] = clamp(out[1], 0, 0.7);
      map[idx + 2] = clamp(out[2] / 6, 0, 0.1);
    }
  }
  return map;
}

export function sample(map: Float32Array, u: number, v: number, channel: number) {
  const x = (u + 1) * 0.5 * (cols - 1),
    y = v * (rows - 1);
  const i = Math.min(cols - 2, Math.floor(x)),
    j = Math.min(rows - 2, Math.floor(y));
  const p = (j * cols + i) * 3 + channel,
    q = p + cols * 3;
  const dx = x - i,
    dy = y - j;
  return (map[p] * (1 - dx) + map[p + 3] * dx) * (1 - dy) + (map[q] * (1 - dx) + map[q + 3] * dx) * dy;
}

export function makeRelighter(weights: Float32Array) {
  if (weights.length !== weightCount || !weights.every(Number.isFinite))
    throw Error('Invalid gel model');
  const cache = new WeakMap<Outline, { photo: HTMLCanvasElement; field: Float32Array }>();
  return (photo: HTMLCanvasElement, outline: Outline) => {
    const previous = cache.get(outline);
    if (previous?.photo === photo) return previous.field;
    const { angle, points } = outline,
      mid = center(points);
    const cs = Math.cos(angle),
      sn = Math.sin(angle);
    const rx = Math.max(...points.map((p) => Math.abs((p.x - mid.x) * cs + (p.y - mid.y) * sn)));
    const ry = Math.max(...points.map((p) => Math.abs((p.y - mid.y) * cs - (p.x - mid.x) * sn)));
    const tile = document.createElement('canvas');
    tile.width = tile.height = 12;
    const c = tile.getContext('2d')!;
    c.translate(6, 6);
    c.scale(6 / Math.max(1, rx * 0.83), 6 / Math.max(1, ry * 0.78));
    c.rotate(-angle);
    c.translate(-mid.x, -mid.y);
    c.drawImage(photo, 0, 0);
    const data = c.getImageData(0, 0, 12, 12).data;
    const patch = Float32Array.from(
      { length: 144 },
      (_, i) => (data[i * 4] + 2 * data[i * 4 + 1] + data[i * 4 + 2]) / 1020,
    );
    const field = generate(weights, inferLight(weights, patch, angle));
    cache.set(outline, { photo, field });
    return field;
  };
}
export type Relighter = ReturnType<typeof makeRelighter>;
export async function loadRelighter() {
  const response = await fetch('/photo/gel-light-v1.bin');
  if (!response.ok) throw Error('Gel model unavailable');
  return makeRelighter(new Float32Array(await response.arrayBuffer()));
}
