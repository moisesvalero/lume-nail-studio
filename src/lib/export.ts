import { catalog } from './catalog';
import { fingers, shapes, lengths, finishes, type Nail } from './options';
export function saveImage(canvas: HTMLCanvasElement, values: Nail[]) {
  const out = document.createElement('canvas');
  out.width = canvas.width;
  const line = Math.round(canvas.width / 29);
  out.height = canvas.height + line * 7;
  const ctx = out.getContext('2d')!,
    g = ctx.createLinearGradient(0, 0, out.width, out.height);
  g.addColorStop(0, '#ffefe3');
  g.addColorStop(1, '#d7b3b0');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.shadowBlur = out.height * 0.04;
  ctx.shadowOffsetY = out.height * 0.035;
  ctx.shadowColor = '#57251e55';
  ctx.drawImage(canvas, 0, 0);
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#552f39';
  ctx.fillStyle = '#fffbf8';
  ctx.fillRect(0, canvas.height, out.width, line * 7);
  ctx.fillStyle = '#552f39';
  ctx.font = out.width / 46 + 'px sans-serif';
  values.forEach((v, i) => {
    const d = catalog[v.design];
    ctx.fillText(
      fingers[i] +
        '   ·   ' +
        d.name +
        ' ' +
        (v.design < 12 ? '' : d.detail) +
        '   ·   ' +
        shapes[v.shape] +
        '   ·   ' +
        lengths[v.length] +
        '   ·   ' +
        finishes[v.finish],
      out.width * 0.035,
      canvas.height + line * (i + 1.1),
      out.width * 0.93,
    );
  });
  ctx.font = out.width / 58 + 'px sans-serif';
  ctx.fillText(
    'Lumé  ·  Female Hand — Lola Stray (Sketchfab), adaptada · CC BY 4.0',
    out.width * 0.03,
    canvas.height + line * 6.4,
  );
  const link = document.createElement('a');
  link.download = 'Lume.png';
  link.href = out.toDataURL();
  link.click();
}
