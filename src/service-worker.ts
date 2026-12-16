/// <reference lib="webworker" />
import { build, files, prerendered, version } from '$service-worker';

const worker = self as unknown as ServiceWorkerGlobalScope;
const prefix = 'lume-offline-';
const cacheName = prefix + version;
const resources = new Set([
  ...build,
  ...prerendered,
  '/',
  ...files.filter((path) => path !== '/lume.png' && !path.startsWith('/licencias/')),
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
  return (await cache.match(path)) ?? fetch(request);
}
worker.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== worker.location.origin || !resources.has(url.pathname)) return;
  event.respondWith(serve(request, url.pathname));
});
