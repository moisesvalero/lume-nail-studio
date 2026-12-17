<script lang="ts">
  import '@fontsource-variable/manrope/index.css';
  import '@fontsource/cormorant-garamond/latin-600.css';
  import './style.css';
  import { onMount, tick } from 'svelte';
  import {
    Camera,
    Undo2,
    Redo2,
    Download,
    Minus,
    Plus,
    Scan,
    Box,
    ChevronDown,
    Sparkles,
    Droplet,
    Rotate3d,
    Info,
    X,
    MousePointer2,
  } from '@lucide/svelte';
  import { fingers, shapes, lengths, finishes, initial, change, type Nail } from '../lib/options';
  import Install from '../lib/Install.svelte';
  import Library from '../lib/Library.svelte';
  import Photo from '../lib/photo/Photo.svelte';
  let photo = $state(false),
    total = $state(0);
  let editor: Photo | undefined = $state();
  let previous: { history: Nail[][]; step: number; selected: number; tone: number } | undefined;
  function switchMode() {
    if (!photo) {
      previous = { history, step, selected, tone };
      history = [current];
      selected = -1;
      step = 0;
    } else if (previous) {
      ({ history, step, selected, tone } = previous);
      previous = undefined;
    }
    total = 0;
    photo = !photo;
  }
  let canvas: HTMLCanvasElement = $state()!;
  let flat = $state(false);
  let ready = $state(false);
  let marker: HTMLDivElement;
  let about: HTMLDialogElement;
  let scene = $state.raw<Awaited<ReturnType<typeof import('../lib/studio').studio>>>();
  let selected = $state(-1),
    step = $state(0),
    error = $state(false);
  let history = $state.raw<Nail[][]>([fingers.map(() => ({ ...initial }))]);
  let current = $derived(history[step]);
  let tone = $state(5);
  function active(key: keyof Nail, v: number) {
    return selected < 0 ? current.every((n) => n[key] === v) : current[selected][key] === v;
  }
  function apply(key: keyof Nail, v: number) {
    commit(change(current, selected, key, v));
  }
  function commit(next: Nail[]) {
    if (JSON.stringify(next) === JSON.stringify(current)) return;
    history = [...history.slice(0, step + 1), next].slice(-60);
    step = history.length - 1;
  }
  function keydown(e: KeyboardEvent) {
    if (!scene) return;
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-0.2, 0],
      ArrowRight: [0.2, 0],
      ArrowDown: [0, -0.2],
      ArrowUp: [0, 0.2],
    };
    if (arrows[e.key]) scene.rotate(...arrows[e.key]);
    else if (e.key === '+' || e.key === '-') scene.zoom(e.key === '+' ? 1.2 : 1 / 1.2);
    else if (e.key === 'Home') scene.reset();
    else if (e.key === 'Escape') selected = -1;
    else return;
    e.preventDefault();
  }
  onMount(() => {
    let alive = true;
    const pick = (i: number) => (selected = i === selected ? -1 : i);
    const original = canvas;
    async function fallback() {
      if (!alive || flat) return;
      flat = true;
      ready = false;
      scene?.destroy();
      scene = undefined;
      marker.hidden = true;
      try {
        await tick();
        const { compatible } = await import('../lib/compat');
        if (alive)
          scene = compatible(
            canvas,
            marker,
            pick,
            () => {
              error = true;
              ready = false;
            },
            (v) => (ready = v),
          );
      } catch {
        error = true;
      }
    }
    original.addEventListener('webglcontextlost', fallback);
    if (new URLSearchParams(location.search).get('modo') === '2d') void fallback();
    else
      import('../lib/studio')
        .then((m) => m.studio(original, marker, pick))
        .then((view) => {
          if (alive && !flat) {
            scene = view;
            ready = true;
          } else view.destroy();
        })
        .catch(fallback);

    return () => {
      alive = false;
      original.removeEventListener('webglcontextlost', fallback);
      scene?.destroy();
    };
  });
  $effect(() => {
    if (!photo) scene?.update(current, selected, tone);
  });
  function removeSlot(index: number) {
    history = history.map((row) => [...row.filter((_, i) => i !== index), row[index]]);
  }
</script>

<svelte:head>
  <title>Lumé · Estudio de uñas 3D</title><meta
    name="description"
    content="Prueba diseños de manicura en 3D. Combina formas, largos y acabados en cada uña."
  />
</svelte:head>
{#snippet attribution()}
  <div class="byline">
    <span>
      Desarrollado por <a href="https://moisesvalero.es/" target="_blank" rel="noopener noreferrer">
        Moisés Valero
      </a>
    </span>
    <a
      class="source"
      href="https://github.com/moisesvalero/lume-nail-studio"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Código de Lumé en GitHub"
      title="Ver código en GitHub"
    >
      <img src="/github.svg" alt="" width="17" height="17" />
    </a>
  </div>
{/snippet}
<header class="flex items-center justify-between">
  <div class="flex items-center">
    <img src="/flor.svg" width="38" height="38" alt="" /><span class="logo">Lumé</span><span
      class="brand"
    >
      Nail Studio
    </span>
  </div>
  <div class="flex items-center gap-1">
    <button class="icon" aria-label="Deshacer" title="Deshacer" disabled={!step} onclick={() => step--}>
      <Undo2 />
    </button>
    <button
      class="icon"
      aria-label="Rehacer"
      title="Rehacer"
      disabled={step === history.length - 1}
      onclick={() => step++}
    >
      <Redo2 />
    </button>
    <Install />
    <button
      aria-label="Guardar imagen"
      class="save flex items-center gap-2"
      disabled={photo ? !total : !ready}
      onclick={() => (photo ? editor?.save() : scene?.save(current))}
    >
      <Download size={17} />Guardar <span>imagen</span>
    </button>
  </div>
</header>
<main>
  <section
    class="stage"
    class:photograph={photo}
    aria-label={photo ? 'Mi mano' : flat ? 'Probador en 2D' : 'Probador en 3D'}
  >
    <div hidden={photo}>
      {#key flat}<canvas
          bind:this={canvas}
          aria-label={flat
            ? 'Mano 2D. Más y menos para zoom. Usa el selector de dedo para editar una uña.'
            : 'Mano 3D. Flechas para girar, más y menos para zoom, Inicio para restaurar. Usa el selector de dedo para editar una uña.'}
          tabindex="0"
          onkeydown={keydown}
        ></canvas>{/key}
      <div class="marker" bind:this={marker} hidden aria-hidden="true"></div>
      <div class="badge flex items-center gap-2" aria-live="polite">
        <Box size={17} />
        {selected < 0 ? (flat ? 'Vista 2D' : 'Vista 3D') : fingers[selected]}
      </div>
      <button class="info icon" aria-label="Información y créditos" onclick={() => about.showModal()}>
        <Info size={19} />
      </button>
      {#if !ready}<div class="status" role="status">
          {#if error}No se pudo cargar la vista. Comprueba la conexión y <button
              class="underline"
              onclick={() => location.reload()}
            >
              vuelve a intentarlo
            </button>.{:else}{flat ? 'Preparando vista 2D…' : 'Preparando el estudio…'}{/if}
        </div>{/if}
      <div class="foot">
        <div class="help flex items-center gap-2">
          {#if flat}Vista 2D · Amplía para desplazar{:else}<Rotate3d size={18} /> Arrastra para girar{/if}
          <span>·</span><MousePointer2 size={15} /> Toca una uña para editarla
        </div>
        <div class="tools flex items-center">
          <button aria-label="Alejar" onclick={() => scene?.zoom(1 / 1.2)}><Minus /></button><button
            aria-label="Acercar"
            onclick={() => scene?.zoom(1.2)}
          >
            <Plus />
          </button><i></i><button
            aria-label="Restaurar vista"
            title="Restaurar vista"
            onclick={() => scene?.reset()}
          >
            <Scan />
          </button>
        </div>
      </div>
    </div>
    {#if photo}
      <Photo {removeSlot} bind:this={editor} {current} bind:total bind:selected exit={switchMode} />
    {:else}
      <button class="myhand" onclick={switchMode}><Camera size={17} />Mi mano</button>
    {/if}
  </section>
  <section class="panel" aria-label="Personalización">
    <div class="inside">
      <div class="flex items-center justify-between gap-2">
        <h1>{photo ? 'Uñas de gel' : 'Tu manicura'}</h1>
        <label class="scope flex items-center">
          <select aria-label="Aplicar a" bind:value={selected}>
            <option value={-1}>
              Todas las uñas
            </option>{#each photo ? Array.from({ length: total }, (_, i) => 'Uña ' + (i + 1)) : fingers as finger, i (finger)}<option
                value={i}
              >
                {finger}
              </option>{/each}
          </select><ChevronDown size={16} />
        </label>
      </div>
      {#snippet controls()}
        <div class="separator"></div>
        <h2>{photo ? 'Forma de gel' : 'Forma'}</h2>
        <div class="forms grid grid-cols-4 gap-2">
          {#each shapes as shape, i (shape)}
            <button aria-pressed={active('shape', i)} onclick={() => apply('shape', i)}>
              <svg
                width="20"
                height="28"
                viewBox="0 0 24 32"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                aria-hidden="true"
              >
                <path
                  d={[
                    'M3 23C3 13 7 3 12 1Q21 7 21 23Q21 30 12 30Q3 30 3 23Z',
                    'M3 23V4Q3 2 5 2H19Q21 2 21 4V23Q21 30 12 30Q3 30 3 23Z',
                    'M3 23V12C3 0 21 0 21 12V23Q21 30 12 30Q3 30 3 23Z',
                    'M3 23L6 3H18L21 23Q21 30 12 30Q3 30 3 23Z',
                  ][i]}
                />
              </svg>
              {shape}
            </button>
          {/each}
        </div>
        {#each [{ key: 'length' as const, label: 'Largo', labels: lengths }, { key: 'finish' as const, label: 'Acabado', labels: finishes }] as row (row.key)}
          <h2>{row.label}</h2>
          <div class="segments flex">
            {#each row.labels as name, i (name)}<button
                class="flex items-center justify-center gap-2"
                aria-pressed={active(row.key, i)}
                onclick={() => apply(row.key, i)}
              >
                {#if row.key === 'finish'}{#if i}<Droplet size={16} />{:else}<Sparkles
                      size={16}
                    />{/if}{/if}{name}
              </button>{/each}
          </div>
        {/each}
      {/snippet}
      {#if photo}{@render controls()}{/if}
      <Library
        {photo}
        {current}
        {selected}
        bind:tone
        apply={(id) => apply('design', id)}
        restore={(n) => {
          selected = -1;
          commit(n);
        }}
      />
      {#if !photo}{@render controls()}{/if}
      {@render attribution()}
    </div>
  </section>
</main>
<dialog bind:this={about} aria-labelledby="credits">
  <button class="icon float-right" aria-label="Cerrar" onclick={() => about.close()}><X /></button>
  <h2 id="credits">Estudio Lumé</h2>
  <p>
    {#if flat}El visor 3D no pudo iniciarse. En 2D puedes ampliar con los botones y arrastrar para
      desplazar la mano.{:else}Arrastra para girar y usa la rueda o pellizca para acercar.{/if} Toca una uña
    para editarla y vuelve a tocarla para aplicar los cambios a todas.
  </p>
  <p>
    Con el visor enfocado, usa + y − para ajustar el zoom. Las flechas {flat
      ? 'desplazan la vista ampliada'
      : 'giran la mano'}. La tecla Inicio restaura la vista.
  </p>
  <p>
    Modelo <a href="https://sketchfab.com/3d-models/female-hand-a374d0680fc047afac0e10ef9fea4c52">
      Female Hand de Lola Stray
    </a>, bajo licencia <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Materiales
    adaptados y uñas remodeladas para Lumé.
  </p>
  {@render attribution()}
</dialog>
