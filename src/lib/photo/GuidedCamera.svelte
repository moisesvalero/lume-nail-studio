<script lang="ts">
  import { onMount } from 'svelte';
  import { surface } from './render';
  import { outline, stability, framingHint } from './guide';
  import { checkPose, type Landmark } from './pose';
  let {
    close,
    native,
    capture,
  }: { close: () => void; native: () => void; capture: (image: File, points?: Landmark[]) => void } =
    $props();
  let dialog: HTMLDialogElement, video: HTMLVideoElement;
  let hint = $state('Permite el acceso a la cámara'),
    failed = $state(false),
    ready = $state(false),
    left = $state(true),
    progress = $state(0),
    taking = $state(false);
  let locked = $state(false);
  let buffer: HTMLCanvasElement | undefined;
  let stream: MediaStream | undefined,
    ended = false,
    timer: ReturnType<typeof setTimeout>;
  const stable = stability();
  function stop() {
    ended = true;
    clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  }
  function fail() {
    if (ended) return;
    stop();
    failed = true;
    ready = false;
    hint = 'No se pudo abrir la guía. Usa la cámara del dispositivo o vuelve para elegir una foto.';
  }
  function frame() {
    const w = video.videoWidth,
      h = video.videoHeight;
    const cw = Math.min(w, h * 0.8),
      ch = cw / 0.8;
    const width = Math.max(4, 4 * Math.floor(Math.min(1600, cw) / 4));
    if (!buffer || buffer.width !== width) buffer = surface(width, width * 1.25);
    const canvas = buffer;
    canvas
      .getContext('2d')!
      .drawImage(video, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, width, width * 1.25);
    return canvas;
  }
  function take(canvas: HTMLCanvasElement, points?: Landmark[]) {
    if (ended || taking) return;
    taking = true;
    clearTimeout(timer);
    canvas.toBlob(
      (blob) => {
        if (ended) return;
        if (!blob) {
          fail();
          return;
        }
        stop();
        capture(new File([blob], 'mano.jpg', { type: 'image/jpeg' }), points);
      },
      'image/jpeg',
      0.97,
    );
  }
  async function scan() {
    if (ended || taking) return;
    try {
      const { hands } = await import('./hand');
      if (ended || taking) return;
      const full = frame(),
        sample = surface(384, 480);
      sample.getContext('2d')!.drawImage(full, 0, 0, 384, 480);
      const { points, side } = await hands(sample);
      if (ended || taking) return;
      let reason = checkPose(points, 384, 480, side);
      if (points.length === 1) left = points[0][4].x > points[0][20].x;
      const hand = points[0];
      if (!reason) reason = framingHint(hand, 384, 480);
      locked = !reason;
      progress = stable(reason ? undefined : hand, 384, performance.now());
      hint = reason || 'Mantén la mano quieta…';
      if (progress === 1) {
        const scale = full.width / 384;
        take(
          full,
          hand.map(({ x, y, z }) => ({ x: x * scale, y: y * scale, z: z * scale })),
        );
        return;
      }
      timer = setTimeout(scan, 150);
    } catch {
      if (!ended && !taking) {
        fail();
      }
    }
  }
  onMount(() => {
    dialog.showModal();
    async function start() {
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (ended) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = media;
        stream.getVideoTracks()[0].onended = fail;
        video.srcObject = media;
        await video.play();
        if (ended) return;
        ready = true;
        hint = 'Coloca la mano en la silueta';
        void scan();
      } catch {
        fail();
      }
    }
    void start();
    return () => {
      stop();
      dialog.close();
    };
  });
</script>

<svelte:document
  onvisibilitychange={() => {
    if (document.hidden) close();
  }}
/>
<dialog bind:this={dialog} oncancel={close} aria-label="Cámara guiada">
  <div class="top"><strong>Encuadra la mano</strong><button onclick={close}>Cerrar</button></div>
  <div class="frame">
    <video bind:this={video} muted playsinline></video>
    <svg viewBox="0 0 220 275" class:left={left && !locked} class:locked aria-hidden="true">
      {#if locked}
        <path
          d="M10 34V19Q10 10 19 10H34 M186 10H201Q210 10 210 19V34 M10 241V256Q10 265 19 265H34 M186 265H201Q210 265 210 256V241"
        />
      {:else}
        <path d={outline} transform="translate(-11 21) scale(1.1)" />{/if}
    </svg>
  </div>
  <progress max="1" value={progress} aria-label="Captura automática"></progress>
  <div role="status">{hint}</div>
  {#if failed}<button onclick={native}>Usar cámara del dispositivo</button>
  {:else}
    <p>{locked ? 'La foto se hará automáticamente.' : 'Apoya la palma y separa un poco los dedos.'}</p>
    <button disabled={!ready || taking} onclick={() => take(frame())}>Hacer foto ahora</button>
  {/if}
</dialog>

<style>
  dialog {
    border: 0;
    border-radius: 22px;
    background: #23191e;
    color: white;
    padding: 16px;
    width: min(94vw, 480px);
    max-height: 96dvh;
    margin: auto;
    text-align: center;
    overflow: auto;
  }
  dialog::backdrop {
    background: #160911da;
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
  }
  button {
    color: #381926;
    background: #ffe6db;
    border-radius: 24px;
    padding: 11px 18px;
    font-weight: 600;
    cursor: pointer;
  }
  .top button {
    background: #ffffff1a;
    color: white;
  }
  button:disabled {
    opacity: 0.55;
  }
  .frame {
    position: relative;
    width: min(100%, 46dvh);
    aspect-ratio: 4/5;
    margin: auto;
    background: #151115;
    border-radius: 16px;
    overflow: hidden;
  }
  video,
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  svg {
    fill: #fff1;
    stroke: white;
    stroke-width: 1.35;
    stroke-dasharray: 5 3;
    filter: drop-shadow(0 1px 2px #0009);
  }
  .left {
    transform: scaleX(-1);
  }
  .locked {
    stroke: #8cffc8;
    stroke-dasharray: none;
    fill: none;
    stroke-width: 2.4;
    stroke-linecap: round;
  }
  progress::-webkit-progress-bar {
    background: #ffffff26;
    border-radius: 10px;
  }
  progress::-webkit-progress-value {
    background: #91efcb;
    border-radius: 10px;
  }
  progress {
    appearance: none;
    border: none;
    background: #ffffff26;
    border-radius: 10px;
    width: 85%;
    height: 4px;
    accent-color: #83edbc;
    margin: 12px auto;
    display: block;
  }
  p {
    font-size: 14px;
    color: #edcfcf;
    margin: 6px 0 12px;
  }
  [role='status'] {
    font-weight: 600;
    margin-bottom: 8px;
  }
</style>
