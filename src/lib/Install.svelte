<script lang="ts">
  import { onMount } from 'svelte';
  import { AppWindow, Smartphone, X, CloudCheck } from '@lucide/svelte';
  import { instructions } from './install';

  let modal: HTMLDialogElement;
  let hidden = $state(false),
    busy = $state(false),
    native = $state(false),
    offlineReady = $state(false);
  let guide = $state(instructions('', 0));
  let mobile = $derived(['Android', 'iPhone', 'iPad'].includes(guide.device));
  onMount(() => {
    guide = instructions(navigator.userAgent, navigator.maxTouchPoints);
    const standalone = window.matchMedia(
      '(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui), (display-mode: window-controls-overlay)',
    );
    let installed = false;
    function display() {
      hidden =
        installed ||
        standalone.matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (hidden) modal.close();
    }
    function complete() {
      installed = true;
      delete window.lumePrompt;
      display();
    }
    function available() {
      native = !!window.lumePrompt;
    }
    available();
    display();
    window.addEventListener('appinstalled', complete);
    window.addEventListener('beforeinstallprompt', available);
    standalone.addEventListener('change', display);
    navigator.serviceWorker?.ready.then(() => (offlineReady = true));
    return () => {
      window.removeEventListener('appinstalled', complete);
      window.removeEventListener('beforeinstallprompt', available);
      standalone.removeEventListener('change', display);
    };
  });
  async function install() {
    const prompt = window.lumePrompt;
    if (!prompt) {
      modal.showModal();
      return;
    }
    delete window.lumePrompt;
    busy = true;
    native = false;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === 'accepted') {
        hidden = true;
        modal.close();
      }
    } catch {
      if (!hidden) modal.showModal();
    } finally {
      busy = false;
    }
  }
</script>

{#if !hidden}
  <button
    class="install"
    disabled={busy}
    title="Instalar Lumé"
    aria-label="Instalar Lumé"
    onclick={install}
  >
    {#if mobile}<Smartphone size={17} />{:else}<AppWindow size={18} />{/if}Instalar
  </button>
{/if}
<dialog bind:this={modal} aria-labelledby="install-title">
  <button class="icon float-right" aria-label="Cerrar instrucciones" onclick={() => modal.close()}>
    <X />
  </button>
  <img src="/icon-192.png" width="46" height="46" alt="" />
  <h2 id="install-title">Instalar Lumé</h2>
  <p>Pasos para {guide.device}</p>
  <ol>
    {#each guide.steps as step (step)}<li>{step}</li>{/each}
  </ol>
  {#if native}<button class="install" onclick={install}>Instalar ahora</button>{/if}
  {#if offlineReady}<div class="ready">
      <CloudCheck size={18} />Estudio disponible sin conexión. Para detectar uñas, usa primero Mi mano
      con internet.
    </div>{/if}
</dialog>

<style>
  .install,
  .ready {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    color: var(--wine);
    font-weight: 700;
    font-size: 13px;
  }
  .install {
    border: 1px solid #e6c6ca;
    border-radius: 26px;
    height: 43px;
    padding: 0 16px;
    margin-left: 10px;
  }
  .install:hover {
    background: #f8ebed;
  }
  dialog img {
    border-radius: 11px;
    width: 46px;
  }
  dialog h2 {
    margin: 18px 0 0;
  }
  dialog p {
    margin: 10px 0 15px;
    color: var(--wine);
    font-weight: 700;
  }
  ol {
    list-style: decimal;
    padding-left: 22px;
    line-height: 1.55;
    font-size: 14px;
  }
  li {
    padding-left: 4px;
    margin: 10px 0;
  }
  li::marker {
    font-weight: 750;
    color: var(--wine);
  }
  .ready {
    border-top: 1px solid var(--line);
    margin-top: 20px;
    padding-top: 16px;
  }
  @media (max-width: 800px) {
    .install {
      height: 38px;
      margin-left: 2px;
      font-size: 12px;
      padding: 0 11px;
    }
    .install :global(svg) {
      display: none;
    }
  }
</style>
