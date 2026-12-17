<script lang="ts">
  import { onMount } from 'svelte';
  import { Search, ChevronLeft, ChevronRight, Check, Shuffle, Heart, X } from '@lucide/svelte';
  import { catalog, tones, palettes, placements, families, findDesigns } from './catalog';
  import { paint } from './paint';
  import { fingers, shapes, finishes, lengths, type Nail } from './options';
  let {
    photo = false,
    current,
    selected,
    tone = $bindable(),
    apply,
    restore,
  }: {
    photo?: boolean;
    current: Nail[];
    selected: number;
    tone: number;
    apply: (id: number) => void;
    restore: (n: Nail[]) => void;
  } = $props();
  type Look = { tone: number; nails: Nail[] };
  let favorites = $state.raw<Look[]>([]),
    family = $state(''),
    color = $state(-1),
    placement = $state(-1),
    search = $state(''),
    page = $state(0),
    saved = $state(false),
    ready = $state(false),
    warning = $state(false);
  let list = $derived(findDesigns(search, family, color, placement));
  const perPage = 8;
  let pages = $derived(Math.max(1, Math.ceil(list.length / perPage)));
  let visible = $derived(list.slice(page * perPage, page * perPage + perPage));
  let look = $derived({ tone, nails: current });
  let match = $derived(favorites.findIndex((f) => JSON.stringify(f) === JSON.stringify(look)));
  const key = 'lume.looks.v1';
  function valid(f: Look) {
    return (
      !!tones[f?.tone] &&
      Array.isArray(f.nails) &&
      f.nails.length === 5 &&
      f.nails.every(
        (n) =>
          n && !!catalog[n.design] && !!shapes[n.shape] && !!lengths[n.length] && !!finishes[n.finish],
      )
    );
  }
  onMount(() => {
    ready = true;
    try {
      const last = Number(localStorage.getItem('lume.tone') ?? 5);
      if (tones[last]) tone = last;
      const stored = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (Array.isArray(stored)) favorites = stored.filter(valid);
    } catch {
      warning = true;
    }
  });
  function store(k: string, value: string) {
    try {
      localStorage.setItem(k, value);
    } catch {
      warning = true;
    }
  }
  function setTone(i: number) {
    tone = i;
    store('lume.tone', String(i));
  }
  function toggle(i: number) {
    favorites = i < 0 ? [look, ...favorites] : favorites.filter((_, index) => index !== i);
    store(key, JSON.stringify(favorites));
  }
  function reset() {
    search = '';
    family = '';
    color = -1;
    placement = -1;
    page = 0;
  }
  function surprise() {
    const choices = list.filter((d) => !active(d.id));
    if (!choices.length) return;
    const item = choices[Math.floor(Math.random() * choices.length)];
    page = Math.floor(list.indexOf(item) / perPage);
    apply(item.id);
  }
  function active(id: number) {
    return selected < 0 ? current.every((n) => n.design === id) : current[selected].design === id;
  }
  const cache = new Map<number, string>();
  function thumb(id: number) {
    if (!ready) return '';
    if (!cache.has(id)) {
      if (cache.size >= 80) cache.delete(cache.keys().next().value!);
      cache.set(id, paint(id, true).toDataURL('image/webp', 0.9));
    }
    return 'url(' + cache.get(id) + ')';
  }
</script>

{#if !photo}<div class="line">
    <h2>Tono de piel</h2>
    <span>{tones[tone][0]}</span>
  </div>
  <div class="tones">
    {#each tones as entry, i (entry[0])}
      <button
        aria-label={entry[0]}
        title={entry[0]}
        aria-pressed={tone === i}
        onclick={() => setTone(i)}
      >
        <i style:background={entry[1]}></i>
      </button>
    {/each}
  </div>
{:else}<p class="natural">Se conservan tu piel, el largo y la forma de tus uñas.</p>{/if}
<div class="line nav">
  <button class:chosen={!saved} aria-pressed={!saved} onclick={() => (saved = false)}>
    Diseños <small>{catalog.length.toLocaleString('es-ES', { useGrouping: true })}</small>
  </button>
  <button class:chosen={saved} aria-pressed={saved} onclick={() => (saved = true)}>
    Favoritas ({favorites.length})
  </button>
  <button
    class="heart"
    class:liked={match >= 0}
    aria-pressed={match >= 0}
    aria-label={match >= 0 ? 'Quitar manicura de favoritas' : 'Guardar manicura en favoritas'}
    title={match >= 0 ? 'Quitar de favoritas' : 'Guardar en favoritas'}
    onclick={() => toggle(match)}
  >
    <Heart size={19} fill={match >= 0 ? 'currentColor' : 'none'} />
  </button>
</div>
{#if warning}<p role="status">
    No se pudo acceder al almacenamiento de este navegador. Los cambios podrían perderse al cerrar.
  </p>{/if}
{#if saved}
  {#each favorites as f, i (f)}
    <div class="saved">
      <button
        class="recall"
        onclick={() => {
          if (!photo) setTone(f.tone);
          restore(f.nails);
        }}
      >
        <span class="mini">
          {#each f.nails as nail, j (j)}<i style:background-image={thumb(nail.design)}></i>{/each}
        </span>
        <span>
          {f.nails.every((n) => n.design === f.nails[0].design)
            ? catalog[f.nails[0].design].name
            : 'Combinación personalizada'}<small>
            {tones[f.tone][0]} · {f.nails.every((n) => n.shape === f.nails[0].shape)
              ? shapes[f.nails[0].shape]
              : 'Varias formas'} · {f.nails.every((n) => n.length === f.nails[0].length)
              ? lengths[f.nails[0].length]
              : 'Varios largos'}
          </small>
        </span>
      </button>
      <button class="icon" aria-label={'Eliminar favorita ' + (i + 1)} onclick={() => toggle(i)}>
        <X />
      </button>
    </div>
  {:else}
    <p>
      Pulsa el corazón para guardar la manicura completa con tu tono de piel y volver a probarla en este
      navegador.
    </p>
  {/each}
{:else}
  <div class="filters">
    <label>
      <Search size={16} /><input
        type="search"
        placeholder="Buscar diseño o color"
        aria-label="Buscar diseño o color"
        bind:value={search}
        oninput={() => (page = 0)}
      />
    </label>
    <button class="shuffle" disabled={!list.length} onclick={surprise}>
      <Shuffle size={15} /> Al azar
    </button>
    <select
      aria-label="Estilo"
      bind:value={family}
      onchange={(e) => {
        page = 0;
        if (e.currentTarget.value === 'Originales') {
          color = -1;
          placement = -1;
        }
      }}
    >
      <option value="">Estilo</option>{#each ['Originales', ...families] as f (f)}<option>
          {f}
        </option>{/each}
    </select>
    <select
      aria-label="Paleta"
      bind:value={color}
      onchange={() => {
        page = 0;
        if (family === 'Originales') family = '';
      }}
    >
      <option value={-1}>Paleta</option>{#each palettes as p, i (i)}<option value={i}>
          {p[0]}
        </option>{/each}
    </select>
    <select
      aria-label="Colocación"
      bind:value={placement}
      onchange={() => {
        page = 0;
        if (family === 'Originales') family = '';
      }}
    >
      <option value={-1}>Colocación</option>{#each placements as item, i (i)}<option value={i}>
          {item}
        </option>{/each}
    </select>
  </div>
  <div class="designs grid grid-cols-4">
    {#each visible as d (d.id)}
      <button title={d.name + ' · ' + d.detail} aria-pressed={active(d.id)} onclick={() => apply(d.id)}>
        <span class="sample" class:matte={d.id === 2} style:background-image={thumb(d.id)}></span>
        <span>
          {d.name}{#if d.id >= 12}<small>
              {palettes[d.palette][0]}<br />{placements[d.placement]}
            </small>{/if}
        </span>
        {#if active(d.id)}<span class="tick"><Check size={11} strokeWidth={3} /></span>{/if}
      </button>
    {/each}
  </div>
  {#if !list.length}<p>Sin resultados. Prueba con «flores», «rojo» o «mármol».</p>{/if}
  <div class="line paging">
    <span aria-live="polite">{list.length} diseños</span>
    {#if family || search || color !== -1 || placement !== -1}<button class="clear" onclick={reset}>
        Limpiar
      </button>{/if}
    <button aria-label="Página anterior" class="icon" disabled={page === 0} onclick={() => page--}>
      <ChevronLeft />
    </button>
    <span>{page + 1} / {pages}</span>
    <button
      aria-label="Página siguiente"
      class="icon"
      disabled={page + 1 >= pages}
      onclick={() => page++}
    >
      <ChevronRight />
    </button>
  </div>
{/if}

<style>
  .natural {
    font-size: 12px;
    margin: 12px 0;
    color: #69404a;
  }
  .line,
  .nav button,
  .filters label,
  .shuffle,
  .saved,
  .recall,
  .mini {
    display: flex;
    align-items: center;
  }
  .line {
    justify-content: space-between;
    font-size: 12px;
    color: #70525c;
  }
  h2 {
    margin: 0;
    color: #39272b;
  }
  .line:has(h2) {
    margin-top: 14px;
  }
  .tones {
    display: flex;
    justify-content: space-between;
    margin: 5px -5px 8px;
  }
  .tones button {
    flex: 1;
    display: grid;
    place-items: center;
    height: 44px;
  }
  .tones i {
    width: clamp(23px, 6.6vw, 31px);
    aspect-ratio: 1;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px #44161c0c;
  }
  .tones [aria-pressed='true'] i {
    outline: 2px solid var(--wine);
    outline-offset: 3px;
  }
  .nav {
    border-bottom: 1px solid var(--line);
    margin-bottom: 13px;
    gap: 18px;
    justify-content: flex-start;
  }
  .nav button {
    gap: 6px;
    height: 44px;
    font-weight: 700;
    font-size: 14px;
    border-bottom: 2px solid transparent;
  }
  .nav .chosen {
    color: var(--wine);
    border-color: currentColor;
  }
  .nav small,
  .heart,
  .shuffle {
    border-radius: 24px;
    color: var(--wine);
    background: #f8ecec;
  }
  .nav small {
    padding: 3px 7px;
    font-size: 11px;
  }
  .nav .heart {
    margin-left: auto;
    width: 40px;
    height: 40px;
    justify-content: center;
    margin-bottom: 6px;
  }
  .nav .liked {
    color: white;
    background: var(--wine);
  }
  .filters {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    margin-bottom: 12px;
  }
  .filters label,
  .filters select {
    background: #fff;
    border-radius: 12px;
    border: 1px solid var(--line);
    height: 37px;
    padding: 0 10px;
    gap: 8px;
    font-size: 12px;
    min-width: 0;
    width: 100%;
  }
  .filters label {
    grid-column: 1/4;
    grid-row: 1;
    width: calc(100% - 98px);
  }
  .filters input {
    min-width: 0;
    flex: 1;
  }
  .filters input::placeholder {
    color: #80696e;
  }
  .shuffle {
    grid-row: 1;
    grid-column: 3;
    justify-self: end;
    padding: 0 12px;
    font-size: 12px;
    font-weight: 700;
    gap: 6px;
  }
  .designs button {
    line-height: 1.16;
    height: 102px;
    gap: 6px;
    font-size: 11px;
  }
  .sample {
    height: 44px;
  }
  .designs small,
  .saved small {
    display: block;
    color: #70525c;
    font-weight: 500;
    font-size: 10px;
    margin-top: 3px;
  }
  .paging {
    justify-content: flex-end;
    gap: 4px;
    margin-bottom: -14px;
  }
  .paging span:first-child {
    margin-right: auto;
  }
  .clear {
    text-decoration: underline;
    color: var(--wine);
    padding: 6px;
  }
  .saved {
    border-bottom: 1px solid var(--line);
    padding: 10px 0;
  }
  .recall {
    flex: 1;
    text-align: left;
    font-size: 12px;
    font-weight: 650;
    gap: 16px;
  }
  .mini {
    gap: 3px;
  }
  .mini i {
    width: 20px;
    height: 35px;
    background-size: cover;
    border-radius: 60% 60% 40% 40%;
    box-shadow:
      inset 3px 0 4px #fff5,
      inset -2px -2px 3px #34122052;
  }
  p {
    font-size: 13px;
    line-height: 1.6;
    margin: 18px 0;
  }
  @media (max-width: 800px) {
    .nav {
      gap: 12px;
    }
    .nav button {
      font-size: 13px;
    }
    .designs button {
      font-size: 10px;
    }
    .designs small {
      font-size: 9px;
    }
    .tones {
      margin-bottom: 2px;
    }
    .mini i {
      width: 16px;
    }
    .filters select {
      padding-inline: 6px;
    }
    .nav small {
      padding: 3px 5px;
    }
  }
</style>
