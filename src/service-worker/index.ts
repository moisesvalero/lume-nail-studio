/// <reference lib="webworker" />
import { assets, immutable, prerendered } from '$app/manifest';
import { version } from '$app/env';

const build = immutable.map(({ path }) => `/${path}`);
const files: string[] = assets.map(({ path }) => `/${path}`);

const worker = self as unknown as ServiceWorkerGlobalScope;
const prefix = 'lume-offline-';
const cacheName = prefix + version;
const optional = new Set([
  ...build.filter((path) => path.endsWith('.wasm')),
  ...files.filter((path) => path.startsWith('/photo/')),
]);
// Los workers de fotografía se guardan bajo demanda.
function isPhotoAsset(path: string) {
  return (
    optional.has(path) ||
    /^\/_app\/immutable\/workers\/(?:assets\/)?[\w.-]+\.(?:js|mjs|wasm)$/.test(path)
  );
}
const resources = new Set([
  ...build.filter((path) => !isPhotoAsset(path)),
  ...prerendered.map(({ path }) => `/${path}`),
  '/',
  ...files.filter(
    (path) => path !== '/lume.png' && !path.startsWith('/licencias/') && !path.startsWith('/photo/'),
  ),
]);

worker.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([...resources])));
});
worker.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((key) => key.startsWith(prefix) && key !== cacheName);
      await Promise.all(old.map((key) => caches.delete(key)));
      await worker.clients.claim();
    })(),
  );
});
async function serve(request: Request, path: string) {
  const cache = await caches.open(cacheName);
  if (request.mode === 'navigate') {
    try {
      const response = await fetch(request);
      if (response.status < 500) return response;
    } catch {
      /* La vista precargada permite iniciar sin red. */
    }
  }
  const saved = await cache.match(path);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok && isPhotoAsset(path)) await cache.put(path, response.clone()).catch(() => {});
  return response;
}
worker.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (
    url.origin !== worker.location.origin ||
    (!resources.has(url.pathname) && !isPhotoAsset(url.pathname))
  )
    return;
  event.respondWith(serve(request, url.pathname));
});
