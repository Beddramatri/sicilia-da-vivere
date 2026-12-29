// Service worker (SOP 04): app shell network-first; data/ network-first con fallback; tile della mappa NON in cache.
const VERSION = "v17";
const SHELL = `shell-${VERSION}`;
const DATA = "data-cache";
const SHELL_FILES = [
  "./", "index.html", "styles.css", "app.js", "hours.js", "planner.js", "annuzza.js", "annuzza-ui.js", "sicily.json", "manifest.webmanifest",
  "i18n/it.json", "i18n/en.json", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png",
  "fonts/rakkas.woff", "fonts/figtree.woff", "brand/shapes.json", "brand/mascotte.svg",
  "vendor/maplibre-gl-4.7.1.js", "vendor/maplibre-gl-4.7.1.css",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("shell-") && k !== SHELL).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === location.origin && url.pathname.includes("/data/")) {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(DATA).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((r) => r || Response.error())));
    return;
  }

  if (url.origin === location.origin && url.pathname.includes("/vendor/")) { // versione nel nome del file: cache-first
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
    return;
  }

  // App shell: network-first, cache solo come fallback offline.
  // Lezioni 2026-12-09: cache-first -> le modifiche non arrivavano; stale-while-revalidate -> HTML vecchio
  // + JS nuovo mescolati (errore in console). Network-first garantisce file coerenti quando c'è rete.
  if (url.origin === location.origin) {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || Response.error())));
    return;
  }
  // tutto il resto (tile OpenFreeMap, immagini Commons): rete diretta, nessuna cache
});
