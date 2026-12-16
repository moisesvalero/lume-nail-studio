import { paint } from './paint';
import { saveImage } from './export';
import type { Nail } from './options';

// Nail beds projected from the initial orthographic camera onto the 1440px hand.
// Each row holds the cuticle centre, nail axis and transverse half-width vector.
const beds = [
  [1013, 1045, 80, -39, 11, 24],
  [1137, 523, 55, -51, 19, 21],
  [980, 315, 51, -73, 25, 18],
  [767, 294, 37, -66, 23, 13],
  [499, 322, 20, -63, 22, 7],
];
const tips = [
  'M-1 .6 Q-.94 .13 0 0 Q.94 .13 1 .6',
  'M-1 .6 L-.96 .06 Q-.95 0 -.84 0 H.84 Q.95 0 .96 .06 L1 .6',
  'M-1 .6 V.37 C-1 -.12 1 -.12 1 .37 V.6',
  'M-1 .6 L-.62 0 H.62 L1 .6',
].map((d) => new Path2D(d + ' V.84 C1 1.05 -1 1.05 -1 .84 Z'));

export function compatible(
  canvas: HTMLCanvasElement,
  marker: HTMLDivElement,
  pick: (i: number) => void,
  failed: () => void,
  ready: (value: boolean) => void,
) {
  const ctx = canvas.getContext('2d')!;
  let skin: HTMLImageElement | undefined;
  let tone = -1,
    selected = -1,
    zoom = 1,
    dx = 0,
    dy = 0;
  let nails: Nail[] = [];
  const patterns = new Map<number, HTMLCanvasElement>();
  let centers: number[][] = [];
  function draw() {
    if (!skin?.naturalWidth || !nails.length) return;
    const scale = Math.min(canvas.width / 1280, canvas.height / 1440) * zoom;
    const ox = canvas.width / 2 + dx - 720 * scale,
      oy = canvas.height / 2 + dy - 720 * scale;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    ctx.drawImage(skin, 0, 0, 1440, 1440);
    centers = nails.map(({ design, length, shape, finish }, i) => {
      const [x, y, a, b, u, v] = beds[i],
        len = [1.09, 1.43, 1.84][length];
      ctx.save();
      ctx.transform(u, v, -a * len, -b * len, x + a * len, y + b * len);
      ctx.clip(tips[shape]);
      if (!patterns.has(design)) patterns.set(design, paint(design));
      ctx.drawImage(patterns.get(design)!, -1, 0, 2, 1);
      const light = ctx.createLinearGradient(-1, 0, 1, 0);
      light.addColorStop(0, '#2b040680');
      light.addColorStop(0.24, finish ? '#ffffff10' : '#ffffff65');
      light.addColorStop(0.45, '#ffffff08');
      light.addColorStop(1, '#340b1055');
      ctx.fillStyle = light;
      ctx.fillRect(-1, 0, 2, 1);
      if (!finish) {
        ctx.fillStyle = '#ffffffaa';
        ctx.beginPath();
        ctx.ellipse(-0.48, 0.46, 0.075, 0.19, 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return [
        ox + (x + (a * len) / 2) * scale,
        oy + (y + (b * len) / 2) * scale,
        Math.hypot(a, b) * len * scale,
      ];
    });
    ctx.restore();
    marker.hidden = selected < 0;
    if (selected >= 0) {
      const [x, y, size] = centers[selected];
      marker.style.left = (x / canvas.width) * 100 + '%';
      marker.style.top = (y / canvas.height) * 100 + '%';
      marker.style.width = (size * canvas.clientWidth) / canvas.width + 14 + 'px';
    }
  }
  function resize() {
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    dx = dy = 0;
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  function changeZoom(factor: number) {
    const next = Math.max(1, Math.min(4, zoom * factor));
    const [x, y] = (factor > 1 && centers[selected]) || [canvas.width / 2, canvas.height / 2];
    dx = ((dx + canvas.width / 2 - x) * next) / zoom;
    dy = ((dy + canvas.height / 2 - y) * next) / zoom;
    zoom = next;
    if (zoom === 1) dx = dy = 0;
    draw();
  }
  function wheel(e: WheelEvent) {
    e.preventDefault();
    changeZoom(e.deltaY < 0 ? 1.12 : 1 / 1.12);
  }
  let start: PointerEvent | undefined;
  let dragged = false;
  function down(e: PointerEvent) {
    dragged = false;
    start = e;
    canvas.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (!start || start.pointerId !== e.pointerId) return;
    const x = e.clientX - start.clientX,
      y = e.clientY - start.clientY;
    if (!dragged && Math.hypot(x, y) <= 6) return;
    dragged = true;
    start = e;
    const ratio = canvas.width / canvas.clientWidth;
    pan(x * ratio, y * ratio);
  }
  function up(e: PointerEvent) {
    if (!start || start.pointerId !== e.pointerId) return;
    move(e);
    start = undefined;
    if (dragged) return;
    const ratio = canvas.width / canvas.clientWidth;
    const rect = canvas.getBoundingClientRect();
    pick(
      centers.findIndex(
        ([cx, cy, d]) =>
          Math.hypot((e.clientX - rect.left) * ratio - cx, (e.clientY - rect.top) * ratio - cy) <
          Math.max(d * 0.58, 17 * ratio),
      ),
    );
  }
  function pan(x: number, y: number) {
    const limit = (zoom - 1) / 2;
    dx = Math.max(-canvas.width * limit, Math.min(canvas.width * limit, dx + x));
    dy = Math.max(-canvas.height * limit, Math.min(canvas.height * limit, dy + y));
    draw();
  }
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('wheel', wheel, { passive: false });
  return {
    update(values: Nail[], index: number, next: number) {
      nails = values;
      selected = index;
      for (const id of patterns.keys()) if (!values.some((v) => v.design === id)) patterns.delete(id);
      if (tone !== next) {
        tone = next;
        ready(false);
        const img = new Image();
        img.onload = () => {
          if (tone === next) {
            skin = img;
            draw();
            ready(true);
          }
        };
        img.onerror = () => {
          if (tone === next) failed();
        };
        img.src = '/compat/skin' + tone + '.webp';
      }
      draw();
    },
    zoom: changeZoom,
    rotate(x: number, y: number) {
      pan(x * 200, y * 200);
    },
    reset() {
      zoom = 1;
      dx = dy = 0;
      draw();
    },
    save(values: Nail[]) {
      if (skin) saveImage(canvas, values);
    },
    destroy() {
      tone = -1;
      observer.disconnect();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('wheel', wheel);
    },
  };
}
