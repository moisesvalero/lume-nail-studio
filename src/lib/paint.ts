import { decorate } from './art';
const colors = [
  '#a30218',
  '#dc9e93',
  '#222126',
  '#edb5aa',
  '#c69247',
  '#173c9c',
  '#10604d',
  '#690522',
  '#f8ede6',
  '#421e44',
  '#fcf8f6',
  '#efb3b0',
];
// A shared UV map keeps the sample and the enamel on the hand in sync.
export function paint(id: number, preview = false) {
  const canvas = document.createElement('canvas');
  canvas.width = preview ? 72 : 256;
  canvas.height = canvas.width * 2;
  const c = canvas.getContext('2d')!;
  if (id >= colors.length) {
    decorate(c, id);
    return canvas;
  }
  c.scale(canvas.width / 256, canvas.width / 256);
  let seed = 937;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  c.fillStyle = colors[id];
  c.fillRect(0, 0, 256, 512);
  if (id === 3) {
    c.fillStyle = '#fffaf6';
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(256, 0);
    c.lineTo(256, 171);
    c.quadraticCurveTo(128, -20, 0, 171);
    c.fill();
  }
  if (id === 9 || id === 5 || id === 6) {
    const g = c.createLinearGradient(0, 140, 256, 360);
    for (const [i, t] of [0, 0.28, 0.46, 0.54, 0.72, 1].entries())
      g.addColorStop(
        t,
        (id === 9
          ? ['#160f20', '#472235', '#d182bd', '#ffcdcf', '#532449', '#180c1f']
          : ['#0005', '#0000', '#fff2', '#fff2', '#0000', '#0005'])[i],
      );
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 512);
  }
  if (id === 10) {
    for (let i = 0; i < 16; i++) {
      c.beginPath();
      let y = random() * 600 - 80;
      c.moveTo(0, y);
      for (let x = 0; x <= 256; x += 3) {
        y += random() * 11 - 4;
        c.lineTo(x, y + 24 * Math.sin(x / 47 + i));
      }
      c.strokeStyle = i % 4 ? '#634b555e' : '#c09553';
      c.shadowColor = '#746475';
      c.shadowBlur = 10;
      c.lineWidth = random() * 2 + 0.6;
      c.stroke();
    }
    c.shadowBlur = 0;
  }
  if (id === 11) {
    for (const [x, y, s] of [
      [74, 156, 0.72],
      [168, 251, 1],
      [92, 359, 0.54],
    ]) {
      c.save();
      c.translate(x, y);
      c.rotate(-0.25);
      c.scale(s, s);
      c.fillStyle = '#ac0022';
      c.fill(new Path2D('M0 29 C-74 -23 -16 -46 0 -18 C16 -46 74 -23 0 29'));
      c.restore();
    }
  }
  for (let i = 0; i < (preview && id !== 4 ? 1200 : 14500); i++) {
    const glitter = id === 4,
      pearl = [5, 6, 9].includes(id);
    c.fillStyle = random() > 0.48 ? '#fff9dd' : '#371320';
    c.globalAlpha = random() * (glitter ? 0.92 : pearl ? 0.5 : id === 2 ? 0.18 : 0.05);
    c.beginPath();
    c.arc(random() * 256, random() * 512, random() * (glitter ? 4 : 1.25), 0, Math.PI * 2);
    c.fill();
  }
  return canvas;
}
