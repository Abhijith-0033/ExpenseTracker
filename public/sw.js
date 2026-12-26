// Gastos PWA Service Worker (v7)
// - Network-first for HTML navigation so new deploys ALWAYS appear immediately.
// - Cache-first for hashed static assets (JS/CSS/fonts/images).
// - Never intercepts .wasm files or Supabase API requests.
const CACHE_NAME = 'gastos-shell-v7';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(['/manifest.json']))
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
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Never cache Supabase auth or database responses
  if (
    url.hostname.endsWith('supabase.co') ||
    url.pathname.startsWith('/auth/') ||
    url.pathname.startsWith('/rest/')
  ) {
    return;
  }

  // Never intercept .wasm files with an HTML fallback
  if (url.pathname.endsWith('.wasm')) {
    event.respondWith(fetch(request));
    return;
  }

  // Network-first for HTML navigations so deployments never stay stuck on old JS bundles
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((c) => c || caches.match('/')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && url.origin === self.location.origin) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
