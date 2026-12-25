// Offline-first service worker. The build fills in CACHE (a hash of every output file) and ASSETS.
// Everything is precached on install and served cache-first. After a deploy, the browser sees a
// changed sw.js, installs the new cache in the background, and the next launch uses it.

const CACHE = "__CACHE__";
const ASSETS = __ASSETS__;

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  // Every page is the same single-page shell.
  const key = req.mode === "navigate" ? "/" : url.pathname;
  e.respondWith(caches.match(key, { cacheName: CACHE }).then((hit) => hit || fetch(req)));
});
