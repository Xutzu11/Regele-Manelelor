// Lightweight, zero-stale-cache Service Worker for Regele Manelelor PWA installability.
// - Never intercepts /api/, /socket.io/, or external audio streams.
// - Always fetches fresh app HTML/JS from network so Fly.io deploys appear immediately.

const CACHE_NAME = 'regele-shell-v4';
const OFFLINE_HTML = `<!doctype html>
<html lang="ro">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
  <title>Regele Manelelor — Offline</title>
  <style>
    body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at top,#1c1033,#090512 70%);color:#fbf7ee;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:24px;text-align:center}
    .card{max-width:340px;width:100%;padding:28px 22px;border-radius:24px;border:1px solid rgba(245,197,66,.38);background:rgba(20,11,36,.92);box-shadow:0 20px 50px rgba(0,0,0,.7)}
    h1{margin:0 0 8px;font-size:20px;letter-spacing:.12em;color:#fce38a;text-transform:uppercase}
    p{margin:0 0 20px;font-size:14px;color:rgba(230,213,169,.82);line-height:1.45}
    button{width:100%;padding:14px 18px;border:0;border-radius:16px;font-size:14px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#160c02;background:linear-gradient(135deg,#fce38a,#f5c542 45%,#c98a12);cursor:pointer}
  </style>
</head>
<body>
  <div class="card">
    <h1>Fără conexiune</h1>
    <p>Verifică internetul și reîncearcă să intri la masa regală.</p>
    <button onclick="location.reload()">Reîncearcă</button>
  </div>
</body>
</html>`;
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

  // Network-first for page navigations so every deploy updates immediately;
  // branded offline page if device has no connectivity
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(
        () =>
          new Response(OFFLINE_HTML, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          })
      )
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
