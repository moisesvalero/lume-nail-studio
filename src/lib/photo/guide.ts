import type { Landmark } from './pose';
export const outline =
  'M66 207 L72 174 Q69 157 55 138 L30 107 C19 93 33 85 43 94 L72 119 Q76 121 75 110 L77 39 C78 26 94 27 94 40 L95 98 Q98 107 101 98 L106 23 C107 10 124 11 123 26 L122 101 Q124 108 128 101 L135 38 C137 24 154 27 152 42 L147 109 Q148 118 153 111 L169 68 C174 57 188 63 185 75 L170 134 Q167 154 148 179 L144 207 Z';

// Compare with the first stable frame so slow drift cannot trigger capture.
export function stability() {
  let anchor: Landmark[] | undefined;
  let frames = 0,
    start = 0,
    last = 0;
  return (points: Landmark[] | undefined, width: number, now: number) => {
    if (
      !points ||
      !anchor ||
      now - last > 2400 ||
      [0, 4, 8, 12, 16, 20].some(
        (i) => Math.hypot(points[i].x - anchor![i].x, points[i].y - anchor![i].y) > width * 0.038,
      )
    ) {
      anchor = points;
      start = now;
      frames = 0;
    }
    last = now;
    frames++;
    return points ? Math.min(1, (frames - 1) / 2, (now - start) / 850) : 0;
  };
}

// The shutter uses the whole fingertip envelope, not the middle knuckle.
// A splayed thumb can otherwise be clipped while the palm looks centred.
export function framingHint(points: Landmark[], width: number, height: number) {
  const tips = [4, 8, 12, 16, 20].map((i) => points[i]);
  const x = tips.map((t) => t.x / width),
    left = Math.min(...x),
    right = Math.max(...x);
  const top = Math.min(...tips.map((t) => t.y / height));
  if (right - left > 0.9 || top < 0.07) return 'Aleja un poco la cámara';
  if (left < 0.055 || right > 0.945 || Math.abs((left + right) / 2 - 0.5) > 0.115)
    return 'Centra los cinco dedos';
  if (top > 0.32) return 'Sube la mano en el encuadre';
  if (Math.hypot(points[5].x - points[17].x, points[5].y - points[17].y) < width * 0.22)
    return 'Acerca un poco la cámara';
  return '';
}
