const scope = self.registration.scope;
const prefix = 'naban:' + scope + ':';
const revision = '';
const cacheName = prefix + (revision || '1.0.0');
const assetQuery = revision ? '?v=' + revision : '';
const absolute = path => new URL(path, scope).href;
const index = absolute('./index.html' + assetQuery);
const docsIndex = absolute('./docs/1.0.0/index.html' + assetQuery);
const pages = new Map([
  [scope, index],
  [absolute('./index.html'), index],
  [absolute('./docs/1.0.0/'), docsIndex],
  [absolute('./docs/1.0.0/index.html'), docsIndex],
]);
const files = new Set([
  index,
  docsIndex,
  ...[
    './css/styles.css',
    './js/naban.js',
    './js/app.js',
    './data/plants.json',
    './data/species.json',
    './data/translations/en.json',
    './data/translations/ar.json',
    './data/translations/fr.json',
  ].map(path => absolute(path + assetQuery)),
  ...[
    './assets/logo.png',
    './assets/olive-tree.webp',
    './assets/olive.webp',
    './assets/fig.webp',
    './assets/pomegranate.webp',
    './assets/dragon-fruit.webp',
    './assets/noto-sans-arabic.woff2',
    './assets/noto-sans-arabic-OFL.txt',
    './data/plants.json',
    './data/species.json',
    './SPECIFICATION.md',
    './LICENSE',
  ].map(absolute),
]);

self.addEventListener('install', event => {
  const requests = [...files].map(url => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(requests)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const page = event.request.mode === 'navigate' && pages.get(url.origin + url.pathname);
  if (!page && !files.has(url.href)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(page || url.href);
    // The offline copy stays with its release even when a newer page is online.
    if (!page && revision && cached) return cached;
    try {
      return await fetch(event.request, { cache: 'no-cache' });
    } catch (error) {
      if (cached) return cached;
      throw error;
    }
  })());
});
