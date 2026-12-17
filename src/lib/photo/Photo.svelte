<script lang="ts">
  import NailWorker from './inference.worker?worker';
  import { onDestroy } from 'svelte';
  import { Camera, Images, Minus, Plus, ArrowLeft, Scan, Trash2, RotateCw } from '@lucide/svelte';
  import type { Nail } from '../options';
  import { center, detect, oval, trace, type Outline, type Point } from './contour';
  import { surface, manicure } from './render';
  let {
    current,
    selected = $bindable(),
    total = $bindable(),
    removeSlot,
    exit,
  }: {
    removeSlot: (i: number) => void;
    current: Nail[];
    selected: number;
    total: number;
    exit: () => void;
  } = $props();
  let source = $state.raw<HTMLCanvasElement>();
  let outlines = $state.raw<Outline[]>([]);
  let canvas: HTMLCanvasElement = $state()!,
    file: HTMLInputElement,
    camera: HTMLInputElement;
  let width = $state(0),
    height = $state(0),
    zoom = $state(1),
    offset = $state({ x: 0, y: 0 });
  let original = $state(false),
    edit = $state(false),
    adding = $state(false),
    busy = $state(false),
    message = $state('');
  let worker: Worker | undefined,
    timer: ReturnType<typeof setTimeout>,
    generation = 0;
  const samples = new Map<number, HTMLCanvasElement>();
  const result = $derived(source ? manicure(source, outlines, current, samples) : undefined);
  const scale = $derived(source ? Math.min(width / source.width, height / source.height) * zoom : 1);
  const ox = $derived((width - (source?.width ?? 0) * scale) / 2 + offset.x);
  const oy = $derived((height - (source?.height ?? 0) * scale) / 2 + offset.y);
  function stop() {
    worker?.terminate();
    worker = undefined;
    clearTimeout(timer);
  }
  onDestroy(() => {
    generation++;
    stop();
  });
  function replace(next: Outline[]) {
    outlines = next;
    total = next.length;
    if (selected >= total) selected = -1;
  }
  function reset() {
    zoom = 1;
    offset = { x: 0, y: 0 };
  }
  function focus(index: number, next: number) {
    if (!source) return;
    const p = outlines[index]
      ? center(outlines[index].points)
      : { x: source.width / 2 - offset.x / scale, y: source.height / 2 - offset.y / scale };
    const z = Math.min(12, Math.max(1, next));
    offset =
      z === 1
        ? { x: 0, y: 0 }
        : {
            x: ((source.width / 2 - p.x) * scale * z) / zoom,
            y: ((source.height / 2 - p.y) * scale * z) / zoom,
          };
    zoom = z;
  }
  function finish(mask: Float32Array | null) {
    if (!source || !busy) return;
    stop();
    busy = false;
    const list = mask ? detect(mask, source.width, source.height) : [];
    replace(list);
    message = list.length
      ? ''
      : mask
        ? 'No se distinguieron uñas. Añádelas a mano.'
        : 'Detección no disponible. Puedes marcar las uñas a mano.';
    if (!list.length) {
      edit = true;
      adding = true;
    }
  }
  async function load(input: HTMLInputElement) {
    const image = input.files?.[0];
    input.value = '';
    if (!image) return;
    if (image.size > 25 * 1024 * 1024) {
      message = 'Elige una foto de menos de 25 MB.';
      return;
    }
    if (!/^image\/(jpeg|png|heic|heif|avif|webp|bmp|gif)$/i.test(image.type)) {
      message = 'Elige una fotografía JPG, PNG, HEIC o WebP.';
      return;
    }
    const id = ++generation;
    stop();
    busy = true;
    message = '';
    original = edit = adding = false;
    selected = -1;
    reset();
    replace([]);
    source = undefined;
    const url = URL.createObjectURL(image);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (generation !== id) return;
      const ratio = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
      const base = surface(Math.round(img.naturalWidth * ratio), Math.round(img.naturalHeight * ratio));
      if (Math.min(base.width, base.height) < 100) throw Error();
      base.getContext('2d')!.drawImage(img, 0, 0, base.width, base.height);
      source = base;
      const small = surface(128, 128).getContext('2d')!;
      small.imageSmoothingQuality = 'high';
      small.drawImage(base, 0, 0, 128, 128);
      worker = new NailWorker();
      worker.onmessage = (e) => {
        if (id === generation) finish(e.data);
      };
      worker.onerror = () => {
        if (id === generation) finish(null);
      };
      timer = setTimeout(() => finish(null), 30000);
      worker.postMessage(small.getImageData(0, 0, 128, 128).data);
    } catch {
      if (generation !== id) return;
      if (source) finish(null);
      else {
        busy = false;
        message = 'No pude leer la imagen. Prueba con una foto JPG o PNG más grande.';
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  export function save() {
    if (!result || busy || !total) return;
    result.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob),
        a = document.createElement('a');
      a.href = url;
      a.download = 'Lume-mi-mano.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
  }
  $effect(() => {
    if (!canvas || !source || !result || !width || !height) return;
    const d = Math.min(devicePixelRatio, 2);
    canvas.width = width * d;
    canvas.height = height * d;
    const c = canvas.getContext('2d')!;
    c.scale(d, d);
    c.translate(ox, oy);
    c.scale(scale, scale);
    c.drawImage(original ? source : result, 0, 0);
    if (original || busy) return;
    outlines.forEach(({ points }, i) => {
      if (i !== selected && !edit) return;
      c.strokeStyle = '#642137';
      c.lineWidth = 3 / scale;
      c.stroke(trace(points));
      c.strokeStyle = 'white';
      c.lineWidth = 1.5 / scale;
      c.stroke(trace(points));
      if (edit && i === selected)
        for (const p of points) {
          c.beginPath();
          c.arc(p.x, p.y, 5 / scale, 0, Math.PI * 2);
          c.fillStyle = '#882844';
          c.fill();
          c.stroke();
        }
    });
  });
  function locationOf(e: PointerEvent) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left - ox) / scale, y: (e.clientY - r.top - oy) / scale };
  }
  let drag:
    | {
        id: number;
        start: Point;
        handle: number;
        previous: Point;
        pan: Point;
        hit: number;
        moved: boolean;
      }
    | undefined;
  function down(e: PointerEvent) {
    if (!source || busy || original || !e.isPrimary) return;
    const p = locationOf(e);
    if (p.x < 0 || p.y < 0 || p.x > source.width || p.y > source.height) return;
    canvas.setPointerCapture(e.pointerId);
    const hit = outlines.findIndex((o) => surfaceForHit.isPointInPath(trace(o.points), p.x, p.y));
    let handle = -1,
      best = 16 / scale;
    if (edit && outlines[selected])
      outlines[selected].points.forEach((q, i) => {
        const distance = Math.hypot(q.x - p.x, q.y - p.y);
        if (distance < best) {
          best = distance;
          handle = i;
        }
      });
    drag = { id: e.pointerId, start: p, previous: p, pan: offset, handle, hit, moved: false };
  }
  const surfaceForHit = surface(1, 1).getContext('2d')!;
  function move(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId || !source) return;
    const p = locationOf(e),
      d = drag;
    const dx = (p.x - d.start.x) * scale + offset.x - d.pan.x,
      dy = (p.y - d.start.y) * scale + offset.y - d.pan.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    if (edit && !adding && outlines[selected] && (d.handle >= 0 || d.hit === selected)) {
      const base = source;
      replace(
        outlines.map((o, i) =>
          i !== selected
            ? o
            : {
                ...o,
                points: o.points.map((q, j) =>
                  d.handle >= 0 && j !== d.handle
                    ? q
                    : {
                        x: Math.max(0, Math.min(base.width, q.x + p.x - d.previous.x)),
                        y: Math.max(0, Math.min(base.height, q.y + p.y - d.previous.y)),
                      },
                ),
              },
        ),
      );
    } else if (zoom > 1) {
      const maxX = (source.width * scale) / 2,
        maxY = (source.height * scale) / 2;
      offset = {
        x: Math.max(-maxX, Math.min(maxX, d.pan.x + dx)),
        y: Math.max(-maxY, Math.min(maxY, d.pan.y + dy)),
      };
    }
    d.previous = p;
  }
  function up(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId || !source) return;
    const d = drag;
    drag = undefined;
    if (d.moved) return;
    if (adding && total < 5) {
      replace([...outlines, oval(d.start.x, d.start.y, Math.min(source.width, source.height) * 0.038)]);
      selected = total - 1;
      adding = false;
      message = '';
      focus(selected, Math.max(zoom, 5));
    } else if (d.handle < 0) {
      selected = !edit && selected === d.hit ? -1 : d.hit;
      if (edit && selected >= 0) focus(selected, Math.max(zoom, 4));
    }
  }
  function nudge(event: KeyboardEvent) {
    if (!edit || !source) return;
    if (adding && event.key === 'Enter' && total < 5) {
      event.preventDefault();
      replace([
        ...outlines,
        oval(source.width / 2, source.height / 2, Math.min(source.width, source.height) * 0.038),
      ]);
      adding = false;
      message = '';
      selected = total - 1;
      reset();
      return;
    }
    if (selected < 0) return;
    if (['+', '=', '-'].includes(event.key)) {
      event.preventDefault();
      const f = event.key === '-' ? 0.95 : 1.05;
      const m = center(outlines[selected].points);
      const base = source;
      replace(
        outlines.map((o, i) =>
          i === selected
            ? {
                ...o,
                points: o.points.map((p) => ({
                  x: Math.max(0, Math.min(base.width, m.x + (p.x - m.x) * f)),
                  y: Math.max(0, Math.min(base.height, m.y + (p.y - m.y) * f)),
                })),
              }
            : o,
        ),
      );
      return;
    }
    const offsets: Record<string, number[]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    if (!offsets[event.key]) return;
    event.preventDefault();
    const [dx, dy] = offsets[event.key].map((n) => n * (event.shiftKey ? 10 : 1));
    const base = source;
    replace(
      outlines.map((o, i) =>
        i === selected
          ? {
              ...o,
              points: o.points.map((p) => ({
                x: Math.max(0, Math.min(base.width, p.x + dx)),
                y: Math.max(0, Math.min(base.height, p.y + dy)),
              })),
            }
          : o,
      ),
    );
  }
  function toggleEdit() {
    edit = !edit;
    adding = false;
    original = false;
    if (edit && total) {
      if (selected < 0) selected = 0;
      focus(selected, 5);
    } else {
      reset();
      selected = -1;
    }
  }
</script>

<div class="photo">
  <input hidden type="file" accept="image/*" bind:this={file} onchange={() => load(file)} />
  <input
    hidden
    type="file"
    accept="image/*"
    capture="environment"
    bind:this={camera}
    onchange={() => load(camera)}
  />
  <div class="bar">
    <button onclick={exit}><ArrowLeft size={16} />Estudio</button>
    {#if source}<button onclick={() => file.click()}><Images size={16} />Otra foto</button>{/if}
  </div>
  {#if !source}
    <div class="welcome">
      <h2>Mi mano</h2>
      <p>
        Fotografía una mano con las uñas hacia arriba, los dedos separados y luz suave. La foto se
        procesa solo en tu dispositivo.
      </p>
      <div class="actions">
        <button class="primary" onclick={() => file.click()}>
          <Images size={17} />Elegir foto
        </button><button onclick={() => camera.click()}><Camera size={17} />Cámara</button>
      </div>
      {#if message}<p role="alert">{message}</p>{/if}
    </div>
  {:else}
    <div class="view" bind:clientWidth={width} bind:clientHeight={height}>
      <canvas
        bind:this={canvas}
        tabindex="0"
        onkeydown={nudge}
        aria-label="Foto de tu mano. Selecciona una uña en el panel o tócala en la foto. Al ajustar, las flechas mueven el contorno y más o menos cambian el tamaño. En Añadir, pulsa Intro para crear una uña."
        onpointerdown={down}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={() => (drag = undefined)}
      ></canvas>
    </div>
    <div class="caption" role="status">
      {busy
        ? 'Localizando uñas en tu dispositivo…'
        : message ||
          (adding
            ? 'Toca el centro de la uña que falta'
            : edit
              ? 'Arrastra los puntos del borde o mueve la uña'
              : original
                ? 'Foto original'
                : total + ' de 5 uñas · Toca una para editarla')}
    </div>
    {#if !busy}
      <div class="actions">
        {#if edit}
          <button
            disabled={total >= 5}
            aria-pressed={adding}
            onclick={() => {
              adding = !adding;
              reset();
              message = '';
            }}
          >
            Añadir
          </button>
          <button
            aria-label="Girar diseño 15 grados"
            disabled={selected < 0}
            onclick={() =>
              replace(
                outlines.map((o, i) => (i === selected ? { ...o, angle: o.angle + Math.PI / 12 } : o)),
              )}
          >
            <RotateCw size={17} />
          </button>
          <button
            aria-label="Eliminar contorno"
            disabled={selected < 0}
            onclick={() => {
              removeSlot(selected);
              replace(outlines.filter((_, i) => i !== selected));
              selected = -1;
              reset();
            }}
          >
            <Trash2 size={17} />
          </button>
          <button class="primary" disabled={!total} onclick={toggleEdit}>Listo</button>
        {:else}
          <button aria-pressed={original} onclick={() => (original = !original)}>
            {original ? 'Después' : 'Antes'}
          </button>
          <button onclick={toggleEdit}>Ajustar</button>
        {/if}
        <button aria-label="Alejar foto" onclick={() => focus(selected, zoom / 1.5)}>
          <Minus size={16} />
        </button>
        <button aria-label="Acercar foto" onclick={() => focus(selected, zoom * 1.5)}>
          <Plus size={16} />
        </button>
        {#if !edit}<button aria-label="Restaurar foto" onclick={reset}><Scan size={16} /></button>{/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .photo {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    background: linear-gradient(125deg, #ead1cb, #fff4eb 48%, #e0b7b2);
    padding: 14px;
    gap: 8px;
    isolation: isolate;
  }
  .view {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    border-radius: 16px;
  }
  canvas {
    filter: none;
    cursor: crosshair;
  }
  .bar,
  .actions,
  button {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  .bar {
    justify-content: space-between;
  }
  button {
    color: #692237;
    background: #fffcfa;
    border-radius: 30px;
    font-weight: 700;
    font-size: 13px;
    min-height: 42px;
    padding: 0 16px;
    justify-content: center;
  }
  .primary,
  button[aria-pressed='true'] {
    color: white;
    background: #84283e;
  }
  .welcome {
    text-align: center;
    margin: auto;
    max-width: 380px;
  }
  .welcome h2 {
    font:
      600 52px 'Cormorant Garamond',
      serif;
    color: #692237;
    margin: 0;
  }
  .welcome p {
    font-size: 15px;
    line-height: 1.55;
    margin: 10px auto 22px;
  }
  .actions {
    justify-content: center;
    flex-wrap: wrap;
  }
  .caption {
    text-align: center;
    font-size: 13px;
    font-weight: 650;
  }
  @media (max-width: 800px), (max-height: 550px) {
    .photo {
      gap: 4px;
      padding: 6px;
      overflow: auto;
    }
    .welcome h2 {
      font-size: 32px;
    }
    .welcome p {
      font-size: 12px;
      margin: 5px auto 12px;
      max-width: 320px;
    }
    button {
      padding: 0 10px;
      font-size: 12px;
      min-height: 36px;
    }
    .caption {
      font-size: 11px;
    }
    .actions {
      gap: 4px;
    }
    .view {
      min-height: 100px;
    }
  }
</style>
