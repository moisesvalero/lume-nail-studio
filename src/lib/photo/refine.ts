import { followMask } from './seam';
import { center, type Outline, type Point } from './contour';

function frame(o: Outline, i: number) {
  const m = center(o.points),
    cs = Math.cos(o.angle),
    sn = Math.sin(o.angle);
  const r = Math.max(...o.points.map((p) => Math.abs((p.x - m.x) * cs + (p.y - m.y) * sn)));
  return { m, cs, sn, r, x: 21 + 42 * (i % 3), y: 32 + 64 * Math.floor(i / 3) };
}

// The sixth atlas slot can inspect a wider field without another inference.
// Only use it when the first pass missed a thumb pointing toward the camera.
function withThumbContext(beds: Outline[], hand?: (Point & { z?: number })[]) {
  if (beds.length !== 5 || beds[0].hidden || !beds[0].estimated || hand?.length !== 21) return beds;
  const tip = hand[4],
    joint = hand[3];
  const depth = (joint.z ?? 0) - (tip.z ?? 0);
  if (depth <= 0.28 * Math.hypot(joint.x - tip.x, joint.y - tip.y)) return beds;
  const o = beds[0],
    { m, sn, cs, r } = frame(o, 0);
  const points = o.points.map((p) => ({
    x: m.x + (p.x - m.x) * 2.15 - sn * r * 0.2,
    y: m.y + (p.y - m.y) * 2.15 + cs * r * 0.2,
  }));
  return [...beds, { angle: o.angle, points }];
}

export function atlas(photo: HTMLCanvasElement, beds: Outline[], hand?: (Point & { z?: number })[]) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 128;
  const c = tile.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  withThumbContext(beds, hand).forEach((o, i) => {
    const { m, r, x, y } = frame(o, i);
    c.save();
    c.translate(x, y);
    c.beginPath();
    c.rect(-21, -32, 42, 64);
    c.clip();
    c.scale(10 / r, 10 / r);
    c.rotate(-o.angle);
    c.translate(-m.x, -m.y);
    c.drawImage(photo, 0, 0);
    c.restore();
  });
  return c.getImageData(0, 0, 128, 128);
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// When a crop has too little signal, constrain only the proximal end of the
// estimate. A wide palm otherwise moves the gel past the cuticle towards the joint.
function limitBed(o: Outline, tip: Point, joint: Point, thumb: boolean) {
  const length = Math.hypot(joint.x - tip.x, joint.y - tip.y);
  if (length < 1) return o;
  const cs = Math.cos(o.angle),
    sn = Math.sin(o.angle);
  const axis = (p: Point) => (p.y - tip.y) * cs - (p.x - tip.x) * sn;
  const edge = Math.min(...o.points.map(axis)),
    root = Math.max(...o.points.map(axis));
  const excess = root - length * (thumb ? 0.38 : 0.35);
  if (excess <= 0 || root <= edge) return o;
  const scale = Math.min(0.26, excess / (root - edge));
  const points = o.points.map((p) => {
    const d = (axis(p) - edge) * scale;
    return { x: p.x + d * sn, y: p.y - d * cs };
  });
  return { ...o, points };
}

// Keep the original estimate available if no valid detail is found.
export function refine(beds: Outline[], mask: Float32Array, hand?: (Point & { z?: number })[]) {
  const crops = withThumbContext(beds, hand);
  const fitted = crops.map((o, i) => {
    if (o.hidden) return o;
    const { m, r, x, y, cs, sn } = frame(o, i);
    const rows = [];
    for (let j = -25; j < 22; j++) {
      let a = -19,
        b = 18;
      const at = (u: number) => mask[(y + j) * 128 + x + u];
      while (a < 18 && at(a) < 0.48) a++;
      while (b > a && at(b) < 0.48) b--;
      if (b - a < 5 || b - a > 32 || a > 3 || b < -3) continue;
      // Do not join two highlights separated by a patch of skin.
      let support = 0;
      for (let k = a; k <= b; k++) if (at(k) >= 0.48) support++;
      if (support < (b - a + 1) * 0.8) continue;
      rows.push({ v: j + 0.5, mid: (a + b + 1) / 2, w: (b - a + 1) / 2 });
    }
    if (rows.length < 13) return o;
    const top = rows[0].v - 0.5,
      base = rows[rows.length - 1].v + 0.5;
    if (base < -6 || base > 20 || top > -6 || base - top > 38 || rows.length < (base - top) * 0.85)
      return o;
    const mid = (top + base) / 2;
    const core = rows.filter((q) => Math.abs(q.v - mid) < (base - top) * 0.32);
    if (core.length < 8) return o;
    const widths = core.map((q) => q.w).sort((a, b) => a - b);
    const wide = widths[Math.floor(widths.length * 0.65)];
    // A short bed may end above the estimated centre. Only accept that
    // displacement for a solid, fingertip-sized region outside the thumb.
    const short = base < 5 || rows.length < 15 || wide < 6.5;
    if (
      // A broad plate must have support across the centre of the tile.
      // Reject large blobs touching both sides or covering too few rows.
      (wide > 14 &&
        (wide > 16.5 ||
          rows.length < 24 ||
          core.filter((q) => q.w >= 13 && Math.abs(q.mid) < 5).length < core.length * 0.75)) ||
      wide < 5 ||
      (short &&
        (i === 0 ||
          rows.reduce((sum, q) => sum + 2 * q.w, 0) < 145 ||
          mid < -15 ||
          base - top > wide * 4.3))
    )
      return o;
    const offset = core.reduce((s, q) => s + q.mid, 0) / core.length;
    const slope =
      core.reduce((s, q) => s + (q.mid - offset) * (q.v - mid), 0) /
      core.reduce((s, q) => s + (q.v - mid) ** 2, 0);
    const turn = clamp(-Math.atan(slope) * 0.75, -0.19, 0.19);
    const angle = o.angle + turn;
    const dx = clamp(offset * 0.94, -5, 5),
      dy = clamp(mid * (short ? 0.95 : 0.9), short ? -13 : -7, 5);
    const rx = clamp(wide * 0.89 + 1.72, 6.7, clamp(wide - 0.6, 12.6, 15.8));
    const ry = clamp((base - top) * 0.46 + 1.25, 8.5, 17.5);
    const prior = o.points.map((_, j) => {
      const t = (2 * Math.PI * j) / o.points.length,
        u = Math.cos(t),
        v = Math.sin(t);
      const px = rx * Math.sign(u) * Math.abs(u) ** 0.76;
      const py = ry * Math.sign(v) * Math.abs(v) ** 0.84;
      return {
        x: x + dx + Math.cos(turn) * px - Math.sin(turn) * py,
        y: y + dy + Math.sin(turn) * px + Math.cos(turn) * py,
      };
    });
    const contour = followMask(prior, { x: x + dx, y: y + dy }, mask);
    // Retain the robust width from the central rows at both sidewall anchors.
    const points = contour.map((point, j) => {
      const p = j === 0 || j === contour.length / 2 ? prior[j] : point;
      return {
        x: m.x + ((cs * (p.x - x) - sn * (p.y - y)) * r) / 10,
        y: m.y + ((sn * (p.x - x) + cs * (p.y - y)) * r) / 10,
      };
    });
    return { angle, points };
  });

  if (crops.length > beds.length) {
    const candidate = fitted.pop()!;
    if (fitted[0] === beds[0] && candidate !== crops[5]) {
      const prior = frame(beds[0], 0),
        next = frame(candidate, 0);
      if (
        next.r > 1.18 * prior.r &&
        next.r < 1.98 * prior.r &&
        Math.hypot(next.m.x - prior.m.x, next.m.y - prior.m.y) < prior.r
      )
        fitted[0] = { ...candidate, wideContext: true };
    }
  }
  if (!hand || hand.length !== 21) return fitted;
  return fitted.map((o, i) => {
    const tip = (i + 1) * 4;
    return o === beds[i] ? limitBed(o, hand[tip], hand[tip - 1], i === 0) : o;
  });
}
