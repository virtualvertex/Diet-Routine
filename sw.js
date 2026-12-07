// Service worker: caches the app shell so Plate opens offline after the first load.
// Bump CACHE when you change any app file so installed copies update.
const CACHE = 'plate-v2-navy-itemticks';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/styles.css',
  './js/app.js', './js/db.js', './js/calc.js', './js/seed.js', './js/store.js', './js/dates.js', './js/daylog.js', './js/suggest.js', './js/ui.js',
  './js/pages/dashboard.js', './js/pages/routine.js', './js/pages/foods.js', './js/pages/meals.js', './js/pages/budget.js', './js/pages/history.js', './js/pages/settings.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined));
      return hit || net;       // cache-first, refresh in background
    })
  );
});
