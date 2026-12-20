const CACHE_NAME = 'tee2beer-static-v3';
const APP_SHELL = [
  '/',
  '/manifest.webmanifest',
  '/logo-96.png',
  '/icon-192.png',
  '/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  // Ne jamais mettre en cache d'appels externes (Supabase, Worker scan/geocoding, tuiles OSM)
  if (url.origin !== self.location.origin) return;
  // Ne jamais mettre en cache d'éventuelles routes API locales
  if (url.pathname.startsWith('/api/')) return;

  const isNavigation = event.request.mode === 'navigate';
  const isStaticAsset =
    url.pathname.startsWith('/assets/') ||
    url.pathname === '/logo-96.png' ||
    url.pathname === '/icon-192.png' ||
    url.pathname === '/icon-512.png' ||
    url.pathname === '/icon-512-maskable.png' ||
    url.pathname === '/apple-touch-icon.png' ||
    url.pathname === '/favicon-32.png' ||
    url.pathname === '/manifest.webmanifest';

  // Network-first pour HTML (évite les versions périmées après déploiement Cloudflare Pages)
  if (isNavigation) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', clone));
          }
          return response;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  // Stale-while-revalidate uniquement pour les assets statiques hashés de l'app shell
  if (isStaticAsset) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const networkFetch = fetch(event.request)
          .then((response) => {
            if (response.ok && response.type === 'basic') {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});
