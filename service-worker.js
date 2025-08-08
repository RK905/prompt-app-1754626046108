// service-worker.js
const CACHE_NAME = 'notes-pwa-shell-v1';
const ASSETS = [
  '/', // navigation fallback
  '/index.html',
  '/script.js',
  '/style.css',
  '/manifest.json',
  // Tailwind CDN (we cache it so styles are available offline)
  'https://cdn.tailwindcss.com'
];

// Install - cache app shell
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS))
      .catch(err => console.warn('SW: cache failed', err))
  );
});

// Activate - cleanup old caches
self.addEventListener('activate', (event) => {
  clients.claim();
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
    ))
  );
});

// Fetch - cache-first for known assets, otherwise network-first with fallback to cache
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // For navigation requests, try network first, fallback to cache (index.html)
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(res => {
        // put a copy in the cache
        const copy = res.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
        return res;
      }).catch(() => caches.match('/index.html'))
    );
    return;
  }

  // For same-origin assets or listed assets, use cache-first
  event.respondWith(
    caches.match(req).then(cached => {
      if (cached) return cached;
      return fetch(req).then(networkRes => {
        // optionally cache fetched assets (except opaque) for future offline use
        if (networkRes && networkRes.status === 200 && networkRes.type !== 'opaque') {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, clone));
        }
        return networkRes;
      }).catch(() => {
        // fallback for image requests (if you had any)
        if (req.destination === 'image') {
          // return a tiny transparent placeholder
          return new Response('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="140"></svg>', {
            headers: { 'Content-Type': 'image/svg+xml' }
          });
        }
      });
    })
  );
});