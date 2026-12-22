const CACHE_NAME = 'tee2beer-static-v6';
const APP_SHELL = [
  '/',
  '/manifest.webmanifest',
  '/logo-96.png',
  '/lh-studio-logo.png',
  '/icon-192.png',
];
const MAX_ASSET_ENTRIES = 45;

async function trimAssetCache(cache) {
  const keys = await cache.keys();
  const assetKeys = keys.filter((req) => new URL(req.url).pathname.startsWith('/assets/'));
  if (assetKeys.length > MAX_ASSET_ENTRIES) {
    const excess = assetKeys.length - MAX_ASSET_ENTRIES;
    await Promise.all(assetKeys.slice(0, excess).map((req) => cache.delete(req)));
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  // Ne jamais mettre en cache d'appels externes (données dynamiques, scan photo, tuiles)
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  const isNavigation = event.request.mode === 'navigate';
  const isHashedAsset = url.pathname.startsWith('/assets/');
  const isAppIconOrManifest =
    url.pathname === '/logo-96.png' ||
    url.pathname === '/lh-studio-logo.png' ||
    url.pathname === '/icon-192.png' ||
    url.pathname === '/icon-512.png' ||
    url.pathname === '/icon-512-maskable.png' ||
    url.pathname === '/apple-touch-icon.png' ||
    url.pathname === '/favicon-32.png' ||
    url.pathname === '/manifest.webmanifest';

  // 1. Network-first (sans cache HTTP intermédiaire) pour HTML
  if (isNavigation) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const clone = response.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put('/', clone)));
          }
          return response;
        })
        .catch(async () => (await caches.match('/')) || Response.error())
    );
    return;
  }

  // 2. Cache-first pour les bundles hashés /assets/* (jamais de fallback HTML mis en cache)
  if (isHashedAsset) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request)
          .then((response) => {
            const ct = (response.headers.get('content-type') || '').toLowerCase();
            if (response.ok && response.type === 'basic' && !ct.includes('text/html')) {
              const clone = response.clone();
              event.waitUntil(
                caches.open(CACHE_NAME).then(async (cache) => {
                  await cache.put(event.request, clone);
                  await trimAssetCache(cache);
                })
              );
            }
            return response;
          })
          .catch(() => Response.error());
      })
    );
    return;
  }

  // 3. Stale-while-revalidate pour les icônes et le manifeste
  if (isAppIconOrManifest) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const networkPromise = fetch(event.request)
          .then((response) => {
            if (response.ok && response.type === 'basic') {
              const clone = response.clone();
              event.waitUntil(
                caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone))
              );
            }
            return response;
          })
          .catch(() => cached || Response.error());
        return cached || networkPromise;
      })
    );
  }
});
