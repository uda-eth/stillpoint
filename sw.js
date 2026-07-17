/* stillpoint service worker — cache-first so the app works with no network,
   forever. Bump VERSION to ship updates. */
const VERSION = 'stillpoint-v2';
const ASSETS = ['./', './index.html', './app.js', './manifest.webmanifest', './icon.svg', './apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  // cache: 'reload' bypasses the HTTP cache — otherwise a VERSION bump can
  // seal stale copies into the new cache and updates never actually ship.
  e.waitUntil(
    caches
      .open(VERSION)
      .then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
