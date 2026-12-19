import { cuticle } from './cuticle';
import { center, type Outline, type Point } from './contour';

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(x, hi));

// Follow the narrow crease from nail to skin at source resolution. A valley
// must have support along the tangent, not just one dark pixel of nail art.
export function fitFold(
  o: Outline,
  photo: ImageData,
  roll = 0,
  origin = { x: 0, y: 0 },
  broad = false,
): Outline {
  const { points, angle } = o;
  const mid = center(points),
    cs = Math.cos(angle),
    sn = Math.sin(angle);
  const radius = Math.max(...points.map((p) => Math.abs((p.x - mid.x) * cs + (p.y - mid.y) * sn)));
  if (radius < 5) return { ...o, roll };
  const { data, width, height } = photo;
  function channel(x: number, y: number, chroma: boolean) {
    // A cuticle can span only one or two pixels in a phone photo. Interpolate
    // before comparing nearby samples to avoid snapping to the pixel grid.
    const u = clamp(x - origin.x - 0.5, 0, width - 1),
      v = clamp(y - origin.y - 0.5, 0, height - 1);
    const left = Math.floor(u),
      top = Math.floor(v),
      fx = u - left,
      fy = v - top;
    const right = Math.min(left + 1, width - 1),
      bottom = Math.min(top + 1, height - 1);
    function at(col: number, row: number) {
      const i = 4 * (row * width + col);
      return chroma ? data[i + 2] - data[i + 1] : (data[i] + 2 * data[i + 1] + data[i + 2]) / 4;
    }
    return (
      (at(left, top) * (1 - fx) + at(right, top) * fx) * (1 - fy) +
      (at(left, bottom) * (1 - fx) + at(right, bottom) * fx) * fy
    );
  }
  // A broad thumb aimed at the lens can have a very different nail axis
  // from its last joint. Fit a tangent to the photographed free edge.
  if (o.wideContext) {
    function reach(u: number) {
      function value(v: number) {
        return channel(mid.x + radius * (cs * u + sn * v), mid.y + radius * (sn * u - cs * v), false);
      }
      const reference = value(0.4);
      for (let j = 14; j <= 48; j++) {
        const d = j / 20;
        // Require a sustained transition away from the plate. A stripe
        // beyond the fingertip must not override its first visible edge.
        const change = value(d - 0.1) - value(d + 0.1);
        if (Math.abs(change) <= 30) continue;
        const sign = Math.sign(change);
        if (
          (value(d - 0.2) - value(d + 0.2)) * sign > 30 &&
          (reference - value(d + 0.35)) * sign > 25 &&
          (reference - value(d + 0.55)) * sign > 25
        )
          return d;
      }
      return 0;
    }
    const slopes: number[] = [];
    for (const u of [0.25, 0.35, 0.45, 0.55, 0.65]) {
      const l = reach(-u),
        r = reach(u);
      if (l && r) slopes.push(Math.atan((l - r) / (2 * u)));
    }
    slopes.sort((a, b) => a - b);
    const turn = slopes[Math.floor(slopes.length / 2)];
    if (
      slopes.length >= 3 &&
      slopes.filter((v) => Math.abs(v - turn) < 0.14).length >= 3 &&
      Math.abs(turn) < 0.56
    ) {
      const c = Math.cos(turn),
        s = Math.sin(turn);
      const aligned = points.map((p) => ({
        x: mid.x + c * (p.x - mid.x) - s * (p.y - mid.y),
        y: mid.y + s * (p.x - mid.x) + c * (p.y - mid.y),
      }));
      // A confirmed broad plate has both sidewalls visible.
      return fitFold({ angle: angle + turn, points: aligned }, photo, roll * 0.45, origin, true);
    }
  }
  // Measure the pad-facing wall at several heights. A pale plate can be
  // brighter than skin, while a plate in shadow has the opposite contrast.
  const side = Math.sign(roll);
  let trim = 0,
    slope = 0,
    foreshorten = 0;
  // If neither segmentation pass found the thumb, its axis alone
  // underestimates rotation. Require a consistent lit pad on that side.
  const inferred = o.estimated && Math.abs(roll) > 0.15 && Math.abs(roll) <= 0.6;
  if (Math.abs(roll) > 0.6 || inferred) {
    const rows = [-0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8].map((v) => {
      const sample = (u: number) =>
        channel(
          mid.x + radius * (cs * side * u - sn * v),
          mid.y + radius * (sn * side * u + cs * v),
          false,
        );
      const pad = (sample(0.94) + sample(0.78)) / 2;
      const plate = (sample(-0.2) + sample(-0.4)) / 2;
      let edge = 0,
        best = 0;
      for (let k = -10; k <= 14; k++) {
        const u = k / 20;
        const change = Math.sign(pad - plate) * (sample(u + 0.14) - sample(u - 0.14));
        const score = change - 8 * Math.abs(u - 0.2);
        if (score > best) {
          best = score;
          edge = u;
        }
      }
      // An edge-on thumb may show only a narrow strip at the silhouette.
      const border = sample(-0.56) - sample(-1.32);
      let ridge = 0;
      for (let j = -6; j <= -2; j++) {
        const u = j / 10;
        ridge = Math.max(ridge, Math.min(sample(u - 0.2), sample(u + 0.2)) - sample(u));
      }
      return { v, edge, contrast: pad - plate, best, border, ridge };
    });
    const contrast = rows.map((r) => r.contrast).sort((a, b) => a - b)[4];
    const valid = rows.filter((r) => r.best > 9 && r.contrast * Math.sign(contrast) > 14);
    const silhouette = rows.filter((r) => r.border > 36);
    if (
      o.estimated &&
      !inferred &&
      silhouette.length >= 6 &&
      (contrast < -20 || silhouette.filter((r) => r.ridge > 5).length >= 3)
    ) {
      // Only a narrow wall is visible. Keep the extension parallel to it.
      trim = contrast < 0 ? 0.89 : 1.09;
      slope = 0.31;
      foreshorten = 0.58;
    } else if (inferred && contrast > 14 && valid.length >= 5) {
      // Only move the estimate toward the shaded side. A strong gradient
      // here can also be the background, so do not rotate the contour.
      trim = clamp((contrast - 12) / 22, 0, 0.72);
    } else if (!inferred && valid.length >= 5) {
      const confidence =
        clamp((Math.abs(contrast) - 14) / 26, 0, 1) * clamp((Math.abs(roll) - 0.6) / 0.18, 0, 1);
      // Median pairwise slope rejects isolated glare and decoration.
      const slopes = valid
        .flatMap((a) =>
          valid.filter((b) => b.v - a.v >= 0.39).map((b) => (b.edge - a.edge) / (b.v - a.v)),
        )
        .sort((a, b) => a - b);
      const tilt = clamp(slopes[Math.floor(slopes.length / 2)], -0.42, 0.55);
      const offsets = valid.map((r) => r.edge - tilt * r.v).sort((a, b) => a - b);
      const inset = 1 - offsets[Math.floor(offsets.length / 2)];
      trim = confidence * clamp(inset, 0.35, contrast > 0 ? 1.02 : 0.56);
      // A bright plate often has a longitudinal highlight. Its slope is
      // weaker evidence than the silhouette of a shaded side-on plate.
      slope = confidence * (contrast > 0 ? tilt : 0.14 * Math.min(0, tilt));
      foreshorten = clamp((slope - 0.06) / 0.34, 0, 1);
    }
  }
  // A nearly edge-on thumb with no mask or distinct crease still has
  // a thinner projected plate. Do not cover the full width of the pad.
  if (!trim && o.estimated && Math.abs(roll) > 0.8) {
    trim = 0.42 * clamp((Math.abs(roll) - 0.8) / 0.2, 0, 1);
  }
  const n = points.length;
  const normals = points.map((p, j) => {
    const a = points[(j + n - 1) % n],
      b = points[(j + 1) % n];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = (b.y - a.y) / len,
      ny = (a.x - b.x) / len;
    const base = clamp((ny * cs - nx * sn + 0.23) * 1.5, 0, 1);
    const step = Math.max(0.55, radius * 0.045);
    function sample(d: number, chroma = false) {
      const x = p.x + nx * d * step,
        y = p.y + ny * d * step;
      return (
        (2 * channel(x, y, chroma) +
          channel(x - ny * step * 2, y + nx * step * 2, chroma) +
          channel(x + ny * step * 2, y - nx * step * 2, chroma)) /
        4
      );
    }
    let peak = 0,
      shift = 0;
    for (let k = -4; k <= 5 && ny * cs - nx * sn > -0.32; k += 0.5) {
      const inside = sample(k - 3),
        outside = sample(k + 3),
        valley = sample(k);
      // At the outer search limit require a transition into darker
      // tissue. An isolated line that returns to the same tone is ambiguous.
      if (k > 3 && inside - outside < 8) continue;
      const groove =
        Math.min(inside - valley, outside - valley) * 0.8 + (inside + outside - 2 * valley) * 0.1;
      // A low-contrast fold sometimes has only a pink-to-skin transition.
      const change = sample(k - 2, true) - sample(k + 2, true);
      const boundary = Math.min(20, change) * 0.72 + clamp(inside - outside, 0, 45) * 0.19;
      const score = Math.max(groove, boundary) - Math.abs(k) * 1.35;
      if (score > peak) {
        peak = score;
        shift = k;
      }
    }
    // Leave the actual fold visible. Compensate for the inward rounding of the spline.
    const rounding = clamp(((2 * p.x - a.x - b.x) * nx + (2 * p.y - a.y - b.y) * ny) / 8, 0, step);
    let delta = (0.55 + 0.45 * base) * (shift * step + rounding) * clamp((peak - 2.5) / 10, 0, 1);
    // A bright plate can leave a pale crescent between the fitted root
    // and a darker fold. Follow only a sustained falloff beyond the fit.
    if (base > 0.65 && !trim && radius >= 10) {
      const inner = Math.min(sample(-1), sample(-2));
      const outer = Math.max(sample(4), sample(5));
      const strength = clamp((inner - outer - 35) / 35, 0, 1);
      if (strength > 0) {
        const threshold = inner * 0.24 + outer * 0.76;
        let crossing = 0;
        while (crossing < 3 && sample(crossing) > threshold) crossing += 0.5;
        delta += strength * base * Math.max(0, crossing * step + rounding - delta);
      }
    }
    return { nx, ny, delta, base };
  });
  const axis = angle - side * Math.atan(0.74 * slope);
  const result = points.map((p, j) => {
    const { nx, ny, delta, base } = normals[j];
    const d = 0.58 * delta + 0.21 * (normals[(j + n - 1) % n].delta + normals[(j + 1) % n].delta);
    // The far (partly hidden) side of an oblique thumb meets the skin
    // higher up than the exposed edge. Mirror this arc for the other hand.
    const inset = base * radius * (0.07 * Math.abs(roll) - 0.085 * roll * (nx * cs + ny * sn));
    const x = p.x + d * nx - inset * sn - mid.x;
    const y = p.y + d * ny + inset * cs - mid.y;
    if (!trim) return { x: mid.x + x, y: mid.y + y };
    // Rotate the complete bed and the extension together. Independently
    // displacing each row would pinch the join with the free edge.
    const u = (x * cs + y * sn) * (1 - 0.42 * trim);
    const v = y * cs - x * sn;
    const shift = -radius * side * trim * (0.56 + 0.09 * foreshorten);
    const depth = v + radius * foreshorten * (o.estimated ? -0.31 : 0.14);
    return {
      x: mid.x + shift * cs + u * Math.cos(axis) - depth * Math.sin(axis),
      y: mid.y + shift * sn + u * Math.sin(axis) + depth * Math.cos(axis),
    };
  });
  fitPolish(result, axis, channel);
  if (roll && foreshorten < 0.8) {
    extendThumb(result, axis, photo, origin, !!o.estimated);
  }
  const profile = !!o.estimated && foreshorten > 0.45;
  return {
    angle: axis,
    points: trim ? result : cuticle(result, axis, radius, channel, broad),
    roll,
    foreshorten,
    profile,
  };
}

// A segmentation can stop at the colour change between the nail bed and
// an existing extension. Require a consistent silhouette on at least three
// parallel rays before recovering the missing portion of a thumbnail.
function extendThumb(
  points: Point[],
  angle: number,
  photo: ImageData,
  origin: Point,
  estimated: boolean,
) {
  const m = center(points),
    c = Math.cos(angle),
    s = Math.sin(angle);
  const localY = (p: Point) => (p.y - m.y) * c - (p.x - m.x) * s;
  const edge = Math.min(...points.map(localY));
  const r = Math.max(...points.map((p) => Math.abs((p.x - m.x) * c + (p.y - m.y) * s)));
  if (r < 5 || edge >= 0) return;
  const hits: number[] = [];
  for (const u of [-0.32, -0.16, 0, 0.16, 0.32]) {
    const read = (v: number) => {
      const x = Math.floor(m.x - origin.x + c * u * r - s * (edge - v * r));
      const y = Math.floor(m.y - origin.y + s * u * r + c * (edge - v * r));
      if (x < 0 || y < 0 || x >= photo.width || y >= photo.height) return;
      const i = 4 * (x + y * photo.width),
        d = photo.data;
      if (d[i + 3] < 240) return;
      return { lum: (d[i] + 2 * d[i + 1] + d[i + 2]) / 4, warm: d[i] - d[i + 2] };
    };
    const start = read(0);
    if (!start) continue;
    for (let k = 1; k <= 19; k++) {
      const v = k / 10,
        a = read(v - 0.18),
        b = read(v + 0.18);
      if (!a || !b) break;
      const boundary = Math.abs(b.lum - a.lum) > 44 && Math.abs(b.lum - start.lum) > 46;
      const cool = start.warm > 36 && b.warm < start.warm * 0.49 && a.warm - b.warm > 14;
      if (boundary || cool) {
        hits.push(v);
        break;
      }
    }
  }
  if (hits.length < 3) return;
  const reach = hits.sort((a, b) => a - b)[Math.floor(hits.length / 2)];
  if (reach < 0.7 || hits.filter((v) => Math.abs(v - reach) < 0.35).length < 3) return;
  const distance = Math.min(reach - 0.18, 1.48) * r;
  for (const p of points) {
    const t = clamp(localY(p) / edge, 0, 1);
    const delta = distance * (estimated ? 0.42 + 0.58 * t : t);
    p.x += s * delta;
    p.y -= c * delta;
  }
}

function fitPolish(
  result: Point[],
  axis: number,
  channel: (x: number, y: number, chroma: boolean) => number,
) {
  // Pink polish has a positive blue-green difference. Use its boundary
  // only when it is visible on several rows and disappears towards skin.
  // Correct the entire wall, not individual vertices or isolated glints.
  const fitted = center(result);
  const c = Math.cos(axis),
    s = Math.sin(axis);
  const lateral = result.map((p) => (p.x - fitted.x) * c + (p.y - fitted.y) * s);
  const min = Math.min(...lateral),
    max = Math.max(...lateral);
  const half = (max - min) / 2;
  if (half < 4) return;
  function gain(sign: number) {
    const offsets: number[] = [];
    for (const v of [-0.5, -0.25, 0, 0.25, 0.5]) {
      const tone = (u: number) =>
        channel(
          fitted.x + half * (sign * u * c - v * s),
          fitted.y + half * (sign * u * s + v * c),
          true,
        );
      const plate = Math.min(tone(0.25), tone(0.55));
      if (plate < 5 || tone(1.48) > 1 || tone(0.9) < 3) continue;
      let edge = 0.9;
      while (edge < 1.4 && tone(edge) > 2) edge += 0.04;
      offsets.push(clamp(edge - 0.94 + Math.min(1.25 / half, 0.1), 0, 0.4));
    }
    if (offsets.length < 3) return 0;
    return offsets.sort((a, b) => a - b)[Math.floor(offsets.length / 2)];
  }
  const left = gain(-1),
    right = gain(1);
  if (!left && !right) return;
  for (const p of result) {
    const across = (p.x - fitted.x) * c + (p.y - fitted.y) * s;
    const shift = (right * (across - min) - left * (max - across)) / 2;
    p.x += shift * c;
    p.y += shift * s;
  }
}

export function fitFolds(beds: Outline[], source: HTMLCanvasElement) {
  if (beds.length < 2) return beds;
  const ctx = source.getContext('2d')!;
  const side = Math.sign(center(beds[1].points).x - center(beds[0].points).x);
  return beds.map((o, i) => {
    if (o.hidden) return o;
    const m = center(o.points);
    const pad =
      Math.ceil(
        Math.max(...o.points.map((p) => Math.hypot(p.x - m.x, p.y - m.y))) * (i === 0 ? 3.4 : 1.6),
      ) + 6;
    const origin = { x: Math.floor(m.x) - pad, y: Math.floor(m.y) - pad };
    const photo = ctx.getImageData(origin.x, origin.y, pad * 2, pad * 2);
    const roll = i === 0 ? side * clamp(Math.abs(Math.sin(o.angle)) * 1.28, 0, 1) : 0;
    return fitFold(o, photo, roll, origin);
  });
}
