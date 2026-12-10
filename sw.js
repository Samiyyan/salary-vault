/* SalaryVault Service Worker — no local icon files required */

const VERSION = "v1.0.0";
const SHELL_CACHE = `salaryvault-shell-${VERSION}`;
const RUNTIME_CACHE = `salaryvault-runtime-${VERSION}`;

/* Only files we know exist. No icons/ folder. */
const SHELL_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json"
];

const CDN_ASSETS = [
  "https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css",
  "https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&display=swap"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL_CACHE);
    await Promise.all(
      SHELL_ASSETS.map((url) =>
        shell.add(new Request(url, { cache: "reload" })).catch(() => {})
      )
    );

    const runtime = await caches.open(RUNTIME_CACHE);
    await Promise.all(
      CDN_ASSETS.map((url) =>
        runtime.add(new Request(url, { mode: "cors", cache: "reload" })).catch(() => {})
      )
    );
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k !== SHELL_CACHE && k !== RUNTIME_CACHE)
        .map((k) => caches.delete(k))
    );
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.enable(); } catch (_) {}
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;

  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const preload = await event.preloadResponse;
        const fresh = preload || (await fetch(req, { cache: "no-store" }));
        const cache = await caches.open(SHELL_CACHE);
        cache.put("./index.html", fresh.clone()).catch(() => {});
        return fresh;
      } catch (_) {
        const cache = await caches.open(SHELL_CACHE);
        return (
          (await cache.match(req)) ||
          (await cache.match("./index.html")) ||
          (await cache.match("./")) ||
          Response.error()
        );
      }
    })());
    return;
  }

  if (sameOrigin) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const cached = await cache.match(req);
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
          return res;
        })
        .catch(() => null);
      return cached || (await network) || Response.error();
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(RUNTIME_CACHE);
    const cached = await cache.match(req);
    const network = fetch(req, { mode: "cors" })
      .then((res) => {
        if (res && (res.ok || res.type === "opaque")) {
          cache.put(req, res.clone()).catch(() => {});
        }
        return res;
      })
      .catch(() => null);
    return cached || (await network) || Response.error();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
