// Service worker: keeps a copy of the app's files so it opens quickly, works without
// internet once opened, and can be installed. The shop's data is never here: it is
// always read from the data folder.
// Paths are relative, because on GitHub Pages the app lives at /<repository-name>/.
const CACHE = 'retail-billing-v4';
const FILES = [
  './', './index.html', './billing.html', './products.html', './history.html', './invoice.html',
  './reports.html', './settings.html', './css/style.css', './manifest.json',
  './icons/icon-192.png', './icons/icon-512.png',
  './lib/sql-wasm.js', './lib/sql-wasm.wasm', './db/schema.sql', './db/seed.sql',
  './js/api.js', './js/calc.js', './js/connect.js', './js/folder.js', './js/format.js', './js/invoice-files.js', './js/invoice-template.js',
  './js/billing.js', './js/dashboard.js', './js/history.js', './js/invoice.js', './js/products.js',
  './js/reports.js', './js/settings.js',
  './js/data/backup.js', './js/data/bills.js', './js/data/dashboard.js', './js/data/database.js',
  './js/data/products.js', './js/data/reports.js', './js/data/router.js', './js/data/sample.js', './js/data/settings.js',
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

// Tries the internet first, so a new version shows at once; uses the saved copy only offline.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
