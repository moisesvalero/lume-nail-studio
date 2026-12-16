import { catalog, palettes } from './catalog';
type Context = CanvasRenderingContext2D;
export function decorate(c: Context, id: number) {
  const { motif: m, palette, placement } = catalog[id];
  const [, , base, light, accent] = palettes[palette];
  let seed = m * 139 + palette + 721;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rect = (color: string | CanvasGradient, x = 0, y = 0, w = 128, h = 256) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  const path = (d: string, color: string | CanvasGradient, width = 0) => {
    const p = new Path2D(d);
    if (width) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke(p);
    } else {
      c.fillStyle = color;
      c.fill(p);
    }
  };
  const oval = (x: number, y: number, r: number, color: string, ry = r, angle = 0) => {
    c.beginPath();
    c.ellipse(x, y, r, ry, angle, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  };
  function stamp(x: number, y: number, scale: number, angle: number, draw: () => void) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(scale, scale);
    draw();
    c.restore();
  }
  const gradient = (g: CanvasGradient, colors: string[]) => {
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  };
  function sparkle(x: number, y: number, size: number, color: string) {
    stamp(x, y, size / 16, 0, () => path('M0 -21 Q1 -2 14 0 Q1 2 0 21 Q-1 2 -14 0 Q-1 -2 0 -21', color));
  }
  function flecks(count: number) {
    for (let i = 0; i < count; i++)
      oval(rand() * 128, rand() * 256, 0.25 + rand() * 1.65, [light, accent, '#fff9', base][i % 4]);
  }
  c.save();
  c.scale(c.canvas.width / 128, c.canvas.height / 256);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  rect(placement === 3 ? accent : '#ebc3b9');
  if (placement === 1) {
    c.clip(new Path2D('M0 0H128V149Q64 68 0 149Z'));
    c.scale(1, 0.54);
  }
  if (placement === 2) c.clip(new Path2D('M0 0H128V216L0 68Z'));
  if (placement === 3) {
    c.beginPath();
    c.roundRect(10, 21, 108, 222, 51);
    c.clip();
    c.translate(10, 21);
    c.scale(108 / 128, 222 / 256);
  }
  rect(base);
  if (m < 5) {
    rect('#ecc4b8');
    const designs = [
      'M-4 88 Q64 8 132 88',
      'M-4 112 Q64 12 132 112',
      'M-4 42 L64 113 L132 42',
      'M-4 84 C45 125 73 7 132 52',
      'M-4 207 Q64 121 132 207',
    ];
    const d = designs[m];
    path(d + 'V-5H-4Z', base);
    path(d, accent, m === 0 ? 3 : 5);
    if (m === 1 || m === 3) {
      c.translate(0, 20);
      path(d, base, 7);
    }
    if (m === 2) path('M0 12L64 80L128 12', light, 4);
    if (m === 4) oval(64, 196, 7, base);
  }
  if (m === 5) rect(gradient(c.createRadialGradient(64, 124, 3, 64, 124, 100), [light, light, base]));
  if (m === 6) rect(gradient(c.createLinearGradient(0, 5, 16, 244), [light, base]));
  if (m === 7)
    rect(
      gradient(c.createLinearGradient(0, 85, 134, 106), [
        base,
        light,
        '#fff',
        base,
        base,
        accent,
        light,
        base,
      ]),
    );
  if (m === 8) {
    rect(
      gradient(c.createLinearGradient(0, 86, 118, 184), [base, base, light, '#fff', light, base, base]),
    );
    c.globalAlpha = 0.35;
    flecks(1800);
    c.globalAlpha = 1;
  }
  if (m === 9) {
    flecks(4300);
    for (let i = 0; i < 8; i++) sparkle(rand() * 98 + 15, rand() * 233, rand() * 10 + 6, '#fff');
  }
  if ((m >= 10 && m <= 14) || (m >= 20 && m <= 24)) {
    const points = [
      [40, 54, 0.78],
      [86, 122, 1],
      [40, 200, 0.87],
      [3, 126, 0.64],
      [116, 222, 0.58],
    ];
    for (const [x, y, size] of points)
      stamp(x, y, size, rand() * 0.9 - 0.45, () => {
        if (m === 10 || m === 11) {
          const n = m === 10 ? 9 : 5;
          for (let i = 0; i < n; i++) {
            c.rotate((2 * Math.PI) / n);
            oval(0, 18, m === 10 ? 5 : 12, light, 14);
            if (m === 11) oval(0, 11, 2, accent, 9);
          }
          oval(0, 0, 8, accent);
          oval(-2, -2, 2, '#fff');
        }
        if (m === 12 || m === 14) {
          path('M-16 41 Q0 18 5 -40', accent, 2.4);
          for (let i = 0; i < 4; i++) {
            const y = 20 - 15 * i;
            for (const side of [-1, 1])
              oval(side * 12 - y * 0.19, y, m === 12 ? 7 : 5, light, m === 12 ? 17 : 10, side * 0.8);
          }
        }
        if (m === 13) {
          path('M0 42V-2', accent, 3);
          path('M0 37Q-25 34 -22 8Q0 21 0 37', accent);
          path('M-22 -31L-8 -17L0 -39L10 -17L23 -31Q23 3 0 6Q-23 4 -22 -31', light);
        }
        if (m === 20) path('M0 28C-73 -24 -15 -44 0 -17C15 -44 73 -24 0 28', light);
        if (m === 21) {
          path('M-17 12Q4 -6 8 -32L17 14', accent, 3);
          oval(-3, -25, 14, accent, 6, 0.45);
          for (const dx of [-17, 17]) {
            oval(dx, 14, 15, light);
            oval(dx - 4, 9, 4, '#ffffffe0');
          }
        }
        if (m === 22) {
          path('M0 0C-51 -61 -49 26 0 0C51 -61 49 26 0 0M0 0Q-16 4 -15 34M0 0Q13 6 22 29', light, 6);
          oval(0, 0, 7, accent);
        }
        if (m === 23) {
          for (const side of [-1, 1]) {
            oval(16 * side, -11, 13, light, 22, side * 0.72);
            oval(12 * side, 13, 10, accent, 15, side * 0.5);
            oval(19 * side, -16, 5, base);
          }
          oval(0, 0, 3, accent, 21);
        }
        if (m === 24) {
          path('M-36 0Q-10 -25 0 -13Q8 -25 36 0Q4 38 -36 0', light);
          path('M-28 1Q0 -4 27 1Q0 7 -28 1', base);
        }
      });
  }
  if (m === 15 || m === 16 || m === 19) {
    if (m === 16) {
      c.translate(64, 128);
      c.rotate(Math.PI / 4);
      c.translate(-64, -128);
    }
    for (let i = -5; i < 10; i++)
      for (let j = -4; j < 12; j++) {
        if ((i + j) % 2 === 0) rect(light, i * 32, j * 32, 32, 32);
        if (m === 19) path('M' + i * 32 + ' ' + j * 32 + 'h32l-32 32Z', (i + j) % 2 ? accent : base);
      }
  }
  if (m === 17)
    for (let i = -6; i < 10; i++)
      path('M' + i * 26 + ' 0l-91 256', i % 3 ? light : accent, i % 3 ? 9 : 3);
  if (m === 18)
    for (let i = 0; i < 6; i++) {
      const n = 15 + i * 49;
      rect(light + '99', n, 0, 19);
      rect(light + '99', 0, n, 128, 19);
      rect(accent, n - 5, 0, 2);
      rect(accent, 0, n - 5, 128, 2);
    }
  if (m === 25 || m === 27 || m === 28) {
    for (let i = 0; i < 21; i++)
      stamp(
        (i % 3) * 49 + rand() * 21,
        Math.floor(i / 3) * 43 + rand() * 23,
        0.65 + rand() * 0.75,
        rand() * 6,
        () => {
          if (m === 25) {
            oval(0, 0, 11, accent, 8);
            path('M-14 3Q-15 -15 2 -10M14 -4Q17 12 0 11', light, 6);
          }
          if (m === 27) {
            c.shadowColor = '#210d0e';
            c.shadowBlur = 10;
            oval(0, 0, 20, light + 'bb', 16);
            oval(4, -3, 14, base + 'dd', 9);
            oval(-9, 6, 6, accent + 'aa');
          }
          if (m === 28) path('M-22 8C-35 -4 -6 -31 5 -12S33 3 15 16Q0 23 -22 8', light);
        },
      );
  }
  if (m === 26 || m === 37)
    for (let i = -1; i < 10; i++) {
      const y = i * 34;
      c.save();
      c.translate(0, y);
      if (m === 26) {
        if (i % 2) c.transform(-1, 0, 0, 1, 128, 0);
        path('M-1 -10 Q40 17 64 -3 T126 7 Q100 1 74 13 T-1 16', light);
      } else path('M-5 15C50 60 70 -40 135 0', i % 3 ? light : accent, i % 3 ? 9 : 4);
      c.restore();
    }
  if (m === 29)
    for (let i = 0; i < 14; i++) {
      let y = rand() * 340 - 90,
        d = 'M0 ' + y;
      for (let x = 0; x <= 130; x += 2) {
        y += rand() * 7 - 2.6;
        d += 'L' + x + ' ' + (y + 12 * Math.sin(x / 21 + i));
      }
      path(d, light + '55', 6);
      path(d, i % 4 ? light : accent, 1.4);
    }
  if (m >= 30 && m <= 34) {
    if (m === 31) {
      rect(gradient(c.createLinearGradient(0, 155, 128, 60), [base, base, light, base, base]));
      flecks(500);
    }
    const stars = [
      [35, 52],
      [87, 86],
      [57, 136],
      [94, 183],
      [38, 208],
    ];
    if (m === 34) path('M35 52L87 86L57 136L94 183L38 208', light, 2);
    for (const [x, y] of stars) {
      if (m === 30)
        stamp(x, y, 1, rand(), () =>
          path('M0 -24L6 -7L23 -7L10 4L15 21L0 11L-15 21L-10 4L-23 -7L-6 -7Z', light),
        );
      else if (m === 32) {
        oval(x, y, 20, light);
        oval(x + 8, y - 6, 17, base);
        sparkle(x + 14, y - 6, 7, accent);
      } else sparkle(x, y, m === 33 ? 21 : 10, light);
      sparkle(x - 22, y + 21, 6, accent);
    }
  }
  if (m === 35)
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 4; j++) oval(j * 36 + 16 * (i % 2), 18 + i * 33, 8, light);
  if (m === 36)
    for (let i = 0; i < 36; i++)
      stamp(rand() * 128, rand() * 256, rand() + 0.45, rand() - 0.5, () =>
        path('M-24 21Q-13 -6 27 -23L19 -7L25 -10L-12 22Z', i % 3 ? light : accent),
      );
  if (m === 38)
    for (let i = 0; i < 95; i++)
      oval(rand() * 128, rand() * 256, 3, i % 3 ? light : accent, 10, rand() * 6);
  if (m === 39)
    for (let i = 0; i < 17; i++) {
      const x = rand() * 128,
        y = rand() * 256,
        r = rand() * 19 + 7;
      rect(
        gradient(c.createRadialGradient(x, y, 0, x, y, r), [light, light + '99', light + '00']),
        x - r,
        y - r,
        2 * r,
        2 * r,
      );
    }
  c.restore();
}
