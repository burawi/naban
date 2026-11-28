const scope = self.registration.scope;
const prefix = 'naban:' + scope + ':';
const cacheName = prefix + '1.0.0';
const absolute = path => new URL(path, scope).href;
const index = absolute('./index.html');
const pages = new Set([scope, index]);
const files = new Set([
  './index.html',
  './assets/logo.png',
  './assets/noto-sans-arabic.woff2',
  './assets/noto-sans-arabic-OFL.txt',
  './css/styles.css',
  './js/naban.js',
  './js/app.js',
  './data/plants.json',
  './data/translations/en.json',
  './data/translations/ar.json',
  './data/translations/fr.json',
  './SPECIFICATION.md',
  './LICENSE',
].map(absolute));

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
  const page = event.request.mode === 'navigate' && pages.has(url.origin + url.pathname);
  if (!page && !files.has(url.href)) return;

  // A query string selects a decoder code inside the same cached page.
  // Network access refreshes the offline copy when the static files change.
  const cacheKey = page ? index : url.href;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    let response;
    try {
      response = await fetch(event.request);
    } catch (error) {
      const cached = await cache.match(cacheKey);
      if (cached) return cached;
      throw error;
    }
    if (response.ok) {
      try { await cache.put(cacheKey, response.clone()); } catch { /* Online access still works. */ }
    }
    return response;
  })());
});
