const scope = new URL(self.registration.scope);
const prefix = 'forma-assets-' + scope.pathname + '-';
const cacheName = prefix + 'v25';
const assets = [
  './',
  './index.html',
  './app.js',
  './ui.js',
  './views.js',
  './gyms.js',
  './rest.js',
  './pip.js',
  './timer.html',
  './timer.js',
  './assets/rest.mp4',
  './forms.js',
  './model.js',
  './style.css',
  './manifest.webmanifest',
  './assets/form-mark.svg',
  './assets/icon-180.png?v=white',
  './assets/icon-192.png?v=white',
  './assets/icon-512.png?v=white',
];
const urls = new Set(assets.map((p) => new URL(p, scope).href));
const startupDirectory = new URL('./assets/startup/', scope).href;
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll(
        assets.map((p) => new Request(new URL(p, scope), { cache: 'reload' })),
      );
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== cacheName)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  url.hash = '';
  if (
    e.request.mode === 'navigate' &&
    url.origin === scope.origin &&
    (url.pathname === scope.pathname ||
      url.pathname === new URL('index.html', scope).pathname)
  ) {
    url.search = '';
  }
  const isStartupImage =
    url.href.startsWith(startupDirectory) && url.pathname.endsWith('.png');
  if (!urls.has(url.href) && !isStartupImage) return;
  // Safari probes the video with byte-range requests. The offline cache
  // holds a full response, which isn't valid for a partial media request.
  if (e.request.headers.has('range') && url.pathname.endsWith('/rest.mp4'))
    return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const hit = await cache.match(url.href);
      if (hit) return hit;
      const response = await fetch(e.request);
      if (isStartupImage && response.ok) {
        await cache.put(url.href, response.clone()).catch(() => {});
      }
      return response;
    })(),
  );
});
