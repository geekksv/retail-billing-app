// Service worker: keeps a copy of the app's pages so they open quickly and the
// app can be installed. Data (/api) always comes from the server, never the copy.
const CACHE = 'retail-billing-v1';
const FILES = [
  '/', '/index.html', '/billing.html', '/products.html', '/history.html', '/invoice.html',
  '/reports.html', '/settings.html', '/css/style.css', '/manifest.json',
  '/js/api.js', '/js/calc.js', '/js/billing.js', '/js/dashboard.js', '/js/history.js',
  '/js/invoice.js', '/js/products.js', '/js/reports.js', '/js/settings.js',
  '/icons/icon-192.png', '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
  self.skipWaiting();
});

// Removes copies saved by older versions.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
  );
  self.clients.claim();
});

// Tries the server first, so changes show at once; uses the saved copy only if the server can't be reached.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
