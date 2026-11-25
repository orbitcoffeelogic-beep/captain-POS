/**
 * CAPTAIN COFFEE POS & KDS v6.0 — OFFLINE-FIRST PWA SERVICE WORKER (Zero CDN)
 * Mengunci seluruh app-shell lokal (HTML, CSS pre-compiled, JS bundle, logo, ikon)
 * sehingga aplikasi 100% dapat dibuka instan tanpa internet maupun CDN eksternal.
 */
const CACHE_NAME = 'captain-pos-v6.0-prod-2';
const NAV_FETCH_TIMEOUT_MS = 3500;
const CORE_ASSETS = [
  './',
  './index.html',
  './styles/app.css',
  './js/app.bundle.js',
  './manifest.json',
  './logo.png',
  './icon-192.png',
  './icon-512.png'
];

function fetchWithTimeout(url, options, timeoutMs) {
  if (typeof AbortController === 'undefined') return fetch(url, options);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, Object.assign({}, options, { signal: controller.signal }))
    .finally(() => clearTimeout(timer));
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const url of CORE_ASSETS) {
        try {
          const req = new Request(url, { mode: 'same-origin' });
          const res = await fetch(req);
          if (res && res.ok) {
            await cache.put(url, res);
          }
        } catch (err) {
          console.warn('[SW v6] Gagal pre-cache aset:', url, err);
        }
      }
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Jangan pernah cache panggilan API Google Apps Script / Gemini
  if (
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com') ||
    url.hostname.includes('generativelanguage.googleapis.com')
  ) {
    return;
  }

  // Network-First untuk dokumen & bundle aplikasi lokal agar selalu terbarui saat online, tapi instan dari cache saat offline
  if (
    req.mode === 'navigate' ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('manifest.json')
  ) {
    event.respondWith(
      fetchWithTimeout(req.url, { cache: 'no-store' }, NAV_FETCH_TIMEOUT_MS)
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const clone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return networkRes;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          if (cached) return cached;
          return caches.match('./index.html');
        })
    );
    return;
  }

  // Cache-First untuk logo & ikon statis
  event.respondWith(
    caches.match(req).then((cachedRes) => {
      const fetchPromise = fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const clone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return networkRes;
        })
        .catch(() => cachedRes);

      return cachedRes || fetchPromise;
    })
  );
});
