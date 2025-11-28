const CACHE_NAME = 'wx-cache-v1';
const PRECACHE = [
  '/',
  '/weather.html',
  '/weather.css',
  '/weather.js',
  '/offline.html',
  '/icons/app-icon.svg'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const API_HOSTS = ['api.openweathermap.org', 'openweathermap.org', 'cdn.jsdelivr.net'];
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // HTML navigation: Network first, fallback to offline
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')));
    return;
  }
  // API and third-party: stale-while-revalidate
  if (API_HOSTS.includes(url.hostname) || url.pathname.startsWith('/.netlify/functions/')) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(e.request);
      const fetchPromise = fetch(e.request).then((res) => { cache.put(e.request, res.clone()); return res; }).catch(() => cached);
      return cached || fetchPromise;
    })());
    return;
  }
  // Static assets: cache-first
  e.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(e.request);
    if (cached) return cached;
    try {
      const res = await fetch(e.request);
      cache.put(e.request, res.clone());
      return res;
    } catch (err) {
      return cached || Response.error();
    }
  })());
});
