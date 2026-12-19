/* Service Worker: App offline startbar machen. KI-Anfragen (/api, Google) laufen nie über den Cache. */
const VERSION = "v3";
// Unterverzeichnis, in dem die App liegt (leer bei eigener Domain, sonst z. B. "/Daten-bertragung-CNC")
const BASE = new URL(self.registration.scope).pathname.replace(/\/$/, "");
const ROOT = BASE + "/";
const SHELL = `pp-shell-${VERSION}`;
const STATIC = `pp-static-${VERSION}`;
const PRECACHE = ["", "/manifest.webmanifest", "/icons/icon.svg", "/icons/icon-192.png", "/demo/musterzeichnung.svg", "/fonts/DejaVuSans.ttf", "/fonts/DejaVuSans-Bold.ttf"].map((p) => (p === "" ? ROOT : BASE + p));

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("pp-") && k !== SHELL && k !== STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request.mode === "navigate" ? ROOT : request, res.clone());
    return res;
  } catch {
    return (await cache.match(request)) || (await cache.match(ROOT)) || Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(SHELL);
  const hit = await cache.match(request);
  const update = fetch(request)
    .then((res) => {
      if (res.ok) cache.put(request, res.clone());
      return res;
    })
    .catch(() => hit);
  return hit || update;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname.startsWith(BASE) ? url.pathname.slice(BASE.length) : url.pathname;
  if (path.startsWith("/api/") || path === "/version.json") return;
  if (request.mode === "navigate") return event.respondWith(networkFirst(request));
  if (path.startsWith("/_next/static/")) return event.respondWith(cacheFirst(request));
  if (path.startsWith("/_next/")) return;
  event.respondWith(staleWhileRevalidate(request));
});
