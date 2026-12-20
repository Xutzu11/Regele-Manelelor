// Lightweight, zero-stale-cache Service Worker for Regele Manelelor PWA installability.
// - Never intercepts /api/, /socket.io/, or external audio streams.
// - Always fetches fresh app HTML/JS from network so Fly.io deploys appear immediately.

const CACHE_NAME = 'regele-shell-v3';
const STATIC_ASSETS = [
  '/manifest.webmanifest?v=2',
  '/crown.svg?v=2',
  '/icon-192.png?v=2',
  '/icon-512.png?v=2',
  '/apple-touch-icon.png?v=2',
];
const STATIC_PATHNAMES = new Set([
  '/manifest.webmanifest',
  '/crown.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) return;

  // Network-first for page navigations so every deploy updates immediately
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match('/').then((cached) => cached || Response.error()))
    );
    return;
  }

  // Cache-first only for versioned static PWA icon/manifest assets
  if (STATIC_ASSETS.includes(url.pathname + url.search) || STATIC_PATHNAMES.has(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((resp) => {
          if (resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return resp;
        });
      })
    );
  }
});
