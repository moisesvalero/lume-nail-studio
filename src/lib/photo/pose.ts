import { center, oval, type Outline, type Point } from './contour';
export type Landmark = Point & { z: number };
const tips = [4, 8, 12, 16, 20];
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// Distances are relative to the width of the palm, independent of resolution.
export function checkPose(hands: Landmark[][], width: number, height: number, side: string) {
  if (hands.length !== 1)
    return hands.length
      ? 'Deja solo una mano en la foto.'
      : 'No se ve la mano completa. Incluye la muñeca y los cinco dedos.';
  const hand = hands[0],
    wrist = hand[0],
    middle = hand[9],
    span = distance(hand[5], hand[17]);
  const a = hand[5],
    b = hand[17];
  const ax = a.x - wrist.x,
    ay = a.y - wrist.y,
    az = a.z - wrist.z;
  const bx = b.x - wrist.x,
    by = b.y - wrist.y,
    bz = b.z - wrist.z;
  const nz = ax * by - ay * bx;
  const facing = nz / Math.hypot(ay * bz - az * by, az * bx - ax * bz, nz);
  if (!Number.isFinite(facing) || Math.abs(facing) < 0.6)
    return 'Coloca la cámara justo encima de la mano, paralela a la mesa.';
  if (facing > 0 !== (side === 'Right'))
    return 'Gira la mano. Apoya la palma en la mesa y muestra las uñas.';
  if (span < Math.min(width, height) * 0.15) return 'Acerca la cámara para que se vean bien las uñas.';
  if (wrist.y - middle.y < span * 0.53 || Math.abs(middle.x - wrist.x) > span * 1.05)
    return 'Orienta la muñeca hacia abajo y los dedos hacia arriba.';
  if (
    Math.abs(hand[5].z - hand[17].z) > 0.68 * span ||
    tips.slice(1).some((i) => hand[i - 2].y - hand[i].y < 0.23 * span)
  )
    return 'Apoya la mano plana y haz la foto desde arriba, con la cámara paralela a la mesa.';
  if (tips.some((k, i) => i > 0 && distance(hand[k], hand[k - 4]) < span * (i === 1 ? 0.4 : 0.19)))
    return 'Separa un poco los cinco dedos, incluido el pulgar.';
  if (
    tips.some(
      (i) => hand[i].y < span * 0.12 || hand[i].x < span * 0.09 || width - hand[i].x < span * 0.09,
    ) ||
    wrist.y > height + span * 0.15 ||
    tips.some((i) => hand[i].y >= height)
  )
    return 'Aleja un poco la cámara. Deja espacio alrededor de las puntas para el gel.';
  return '';
}

// Only suppress an inferred thumbnail if it is behind the index and
// projects inside its footprint. Keep its slot so manual editing is possible.
function thumbBehindIndex(hand: Landmark[]) {
  const span = distance(hand[5], hand[17]),
    tip = hand[4];
  return [5, 6, 7].some((i) => {
    const a = hand[i],
      b = hand[i + 1],
      dx = b.x - a.x,
      dy = b.y - a.y;
    const t = Math.max(
      0,
      Math.min(1, ((tip.x - a.x) * dx + (tip.y - a.y) * dy) / Math.max(1, dx * dx + dy * dy)),
    );
    return (
      tip.z - (a.z + t * (b.z - a.z)) > 0.2 * span &&
      Math.hypot(tip.x - a.x - t * dx, tip.y - a.y - t * dy) < 0.21 * span
    );
  });
}

// Match at most one segment to each fingertip. A mask elsewhere in the frame
// can never become an extension. Finger order matches the studio editor.
export function fitBeds(hand: Landmark[], masks: Outline[]) {
  const span = distance(hand[5], hand[17]),
    unused = new Set(masks);
  let matched = 0;
  const beds = tips.map((i, k) => {
    const tip = hand[i],
      joint = hand[i - 1];
    const angle = Math.atan2(tip.x - joint.x, joint.y - tip.y);
    const cs = Math.cos(angle),
      sn = Math.sin(angle);
    const radius = span * [0.088, 0.083, 0.086, 0.079, 0.065][k];
    const estimate = { x: tip.x - sn * radius * 0.49, y: tip.y + cs * radius * 0.49 };
    let mask: Outline | undefined,
      best = radius * 1.35;
    for (const item of unused) {
      const m = center(item.points),
        d = distance(m, estimate);
      const size = Math.max(...item.points.map((p) => distance(p, m)));
      if (d < best && size < radius * 2.35 && size > radius * 0.45) {
        mask = item;
        best = d;
      }
    }
    if (mask) {
      unused.delete(mask);
      matched++;
    }
    const mid = mask ? center(mask.points) : estimate;
    const blend = mask ? 0.65 : 0;
    const anchor = {
      x: estimate.x + (mid.x - estimate.x) * blend,
      y: estimate.y + (mid.y - estimate.y) * blend,
    };
    const local =
      mask?.points.map((p) => ({
        x: (p.x - mid.x) * cs + (p.y - mid.y) * sn,
        y: (p.y - mid.y) * cs - (p.x - mid.x) * sn,
      })) ?? [];
    const extent = (axis: 'x' | 'y') => {
      const v = local.map((p) => p[axis]);
      return (Math.max(...v) - Math.min(...v)) / 2;
    };
    const r = mask ? Math.max(0.91 * radius, Math.min(1.2 * radius, extent('x'))) : radius;
    const half = mask ? Math.max(1.31 * radius, Math.min(1.68 * radius, extent('y'))) : radius * 1.36;
    const points = oval(0, 0, 1).points.map((p) => {
      // Round the sidewalls into a flatter proximal arc, following the base of the nail.
      const t = p.y / 1.45;
      let x = r * Math.sign(p.x) * Math.abs(p.x) ** 0.73,
        y = half * Math.sign(t) * Math.abs(t) ** 0.72 + 0.26 * radius;
      // Preserve the measured cuticle, regularising only noisy boundary points.
      if (mask && p.y > 0) {
        const direction = Math.atan2(p.y / 1.45, p.x);
        const nearest = local.reduce((best, q) => {
          const score = (v: Point) => Math.cos(Math.atan2(v.y / half, v.x / r) - direction);
          return score(q) > score(best) ? q : best;
        });
        const mix = 0.5 * Math.min(1, p.y);
        x += Math.max(-0.28 * r, Math.min(0.28 * r, nearest.x - x)) * mix;
        y += Math.max(-0.22 * half, Math.min(0.22 * half, nearest.y - y)) * mix;
      }
      return { x: anchor.x + x * cs - y * sn, y: anchor.y + x * sn + y * cs };
    });
    return { angle, points, estimated: !mask, hidden: k === 0 && !mask && thumbBehindIndex(hand) };
  });
  return { beds, matched };
}
