/* AgriCycle Privacy-Safe Service Worker (Phase 7)
 * Caches ONLY static public assets. NEVER caches API, auth, orders, PII or mutations.
 */
const CACHE_NAME = "agricycle-static-v1";
const STATIC_ASSETS = ["/manifest.webmanifest", "/icon-192.png", "/icon-512.png"];
const PRIVATE_PREFIXES = [
  "/api/",
  "/admin",
  "/profile",
  "/checkout",
  "/cart",
  "/dashboard",
  "/farmer",
  "/rfq",
  "/messages",
  "/notifications",
  "/organizations",
  "/auth",
  "/payment",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS).catch(() => undefined))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // On signout, purge caches so no stale state survives user logout
  if (url.pathname.startsWith("/auth/signout")) {
    event.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))));
    return;
  }

  // Explicitly bypass all private, auth, and API paths (network-only)
  if (PRIVATE_PREFIXES.some((p) => url.pathname === p || url.pathname.startsWith(p))) {
    return;
  }

  const isStaticAsset =
    STATIC_ASSETS.includes(url.pathname) || url.pathname.startsWith("/_next/static/");
  if (!isStaticAsset) return;

  event.respondWith(
    caches.match(req).then(
      (cached) =>
        cached ||
        fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => undefined);
          }
          return res;
        })
    )
  );
});
