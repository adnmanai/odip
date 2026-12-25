const SHELL_CACHE = "odip-shell-v4";
const DATA_CACHE = "odip-data-v4";
const BASE_PATH = self.location.pathname.replace(/sw\.js$/, "");
const SHELL_ASSETS = [BASE_PATH, `${BASE_PATH}index.html`, `${BASE_PATH}manifest.webmanifest`];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE && key !== DATA_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;

  // Network-first for HTML navigations so deploys never serve stale hashed asset links.
  if (
    event.request.mode === "navigate" ||
    url.pathname === BASE_PATH ||
    url.pathname.endsWith("/index.html")
  ) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => caches.match(event.request).then((c) => c || caches.match(`${BASE_PATH}index.html`)))
    );
    return;
  }

  // Stale-while-revalidate for compact JSON dataset snapshots
  if (url.pathname.startsWith(`${BASE_PATH}data/`) && url.pathname.endsWith(".json")) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        const cached = await cache.match(event.request);
        const networkPromise = fetch(event.request).then((response) => {
          if (response.ok) cache.put(event.request, response.clone());
          return response;
        });
        return cached || networkPromise;
      })
    );
    return;
  }

  // Let hashed JS/CSS/WASM/worker assets and binary Parquet files stream natively
  // (preserves WebAssembly.instantiateStreaming and HTTP Range requests).
});
