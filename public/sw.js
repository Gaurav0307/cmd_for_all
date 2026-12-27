'use strict';

const CACHE_VERSION = 'cmd-for-all-v2.0.5';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const API_CACHE = `${CACHE_VERSION}-api`;

const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/css/styles.css',
  '/js/icons.js',
  '/js/features.js',
  '/js/sandbox.js',
  '/js/app.js',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const staticCache = await caches.open(STATIC_CACHE);
      await staticCache.addAll(PRECACHE_ASSETS);

      // Precache the entire command bundle for 100% offline learning immediately on install.
      try {
        const apiCache = await caches.open(API_CACHE);
        const res = await fetch('/api/bundle', { cache: 'reload' });
        if (res.ok) {
          await apiCache.put('/api/bundle', res.clone());
        }
      } catch {
        // Ignore if installed while offline; runtime fetch will populate later.
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== STATIC_CACHE && key !== API_CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // API requests: Network-first with cache fallback
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(API_CACHE);
        try {
          const response = await fetch(request);
          if (response.ok) {
            cache.put(request, response.clone());
          }
          return response;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          return new Response(
            JSON.stringify({ error: 'Offline and no cached data available.' }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json' },
            }
          );
        }
      })()
    );
    return;
  }

  // SPA navigation requests: serve cached app shell when offline
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(request);
          if (networkResponse.ok && (url.pathname === '/' || url.pathname === '/index.html')) {
            const cache = await caches.open(STATIC_CACHE);
            cache.put('/index.html', networkResponse.clone());
          }
          return networkResponse;
        } catch {
          const cache = await caches.open(STATIC_CACHE);
          return (
            (await cache.match('/index.html')) ||
            (await cache.match('/offline.html'))
          );
        }
      })()
    );
    return;
  }

  // Static assets: Stale-while-revalidate for snappy loads + seamless updates
  event.respondWith(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      const cached = await cache.match(request);
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (networkResponse.ok) {
            cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        })
        .catch(() => null);

      return cached || (await fetchPromise) || (await cache.match('/offline.html'));
    })()
  );
});
