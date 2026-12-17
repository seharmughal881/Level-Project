/* PakTestPro service worker.
 *
 * Written by hand, no build step and no library: it ships as-is and stays readable.
 * Design notes, because the rules here are deliberate:
 *
 *  - Private pages are never stored. Anything under /login (the institute portal) is passed
 *    straight to the network and never enters a cache, so an institute's dashboard can never
 *    be served from a shared device's cache.
 *  - Large PDFs are never cached automatically. A paper enters the papers cache only when the
 *    student taps "Save for offline"; the page writes it, this worker only reads it back.
 *  - Caches are bounded. Pages and assets are trimmed to a fixed number of entries, oldest
 *    first, and a quota error triggers a trim-and-retry instead of an unhandled rejection.
 *  - Slow connections are not treated as offline. A navigation only falls back to the cache
 *    after a timeout if there is something cached; otherwise it waits for the network.
 *
 * The version comes from the ?v= on the registration URL (the build id), so a deploy creates a
 * new worker and retires HTML that points at the previous build's JS chunks.
 */

const VERSION = new URL(self.location.href).searchParams.get("v") || "dev";

const SHELL = `ptp-shell-${VERSION}`;
const PAGES = `ptp-pages-${VERSION}`;
const ASSETS = "ptp-assets-v1"; // keyed by content hash upstream, so it survives deploys
const PAPERS = "ptp-papers-v1"; // student downloads — survives deploys, cleared only by the user

/** Keep this in step with lib/offline/constants.ts (PAPERS_CACHE). */
const KEEP = new Set([SHELL, PAGES, ASSETS, PAPERS]);

const OFFLINE_URL = "/offline";

/**
 * The smallest set that makes an offline launch work. The downloads screen is in it because
 * the offline page sends people there, and a student who is offline and has never opened it
 * would otherwise hit a dead link to their own saved papers. Icons stay out: the launcher has them.
 */
const PRECACHE = [OFFLINE_URL, "/student/downloads", "/manifest.webmanifest"];

const LIMITS = { [PAGES]: 40, [ASSETS]: 160 };

/* ------------------------------------------------------------------ install / activate */

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL);
      const pages = await caches.open(PAGES);
      // addAll fails the whole install if one entry 404s; take them one at a time instead.
      await Promise.all(
        PRECACHE.map(async (url) => {
          try {
            const res = await fetch(url, { cache: "reload" });
            if (!res.ok) return;
            // The shell copy is the fallback; the page copy is what a navigation to that URL
            // is answered from, through the ordinary page route.
            if (url !== "/manifest.webmanifest") await pages.put(url, res.clone());
            await cache.put(url, res);
          } catch {
            /* it will be fetched on first use instead */
          }
        }),
      );
      // Take over as soon as this build is installed. The alternative — waiting for every tab
      // to close — leaves a phone serving an old build for days, and the page a student is
      // reading keeps working either way: its chunks are content-hashed and still on the server.
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.map((n) => (n.startsWith("ptp-") && !KEEP.has(n) ? caches.delete(n) : null)));
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

/* ------------------------------------------------------------------ cache helpers */

/** Trim a cache to its limit, oldest entry first (Cache.keys() is insertion-ordered). */
async function trim(cacheName) {
  const limit = LIMITS[cacheName];
  if (!limit) return;
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= limit) return;
  await Promise.all(keys.slice(0, keys.length - limit).map((k) => cache.delete(k)));
}

/** Store a response, making room once if the device is out of quota. */
async function put(cacheName, request, response) {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response);
    await trim(cacheName);
  } catch {
    // Most likely QuotaExceededError: drop half of this cache and let the next write succeed.
    try {
      const cache = await caches.open(cacheName);
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.ceil(keys.length / 2)).map((k) => cache.delete(k)));
    } catch {
      /* nothing more to do: serving the response matters more than storing it */
    }
  }
}

/** A response worth storing: a real 200 from us, not a partial or opaque one. */
const cacheable = (res) => res && res.status === 200 && res.type === "basic";

/* ------------------------------------------------------------------ request classes */

const isPrivate = (url) => url.pathname === "/login" || url.pathname.startsWith("/login/");

/** React Server Component payloads: per-build and per-router-state, never reusable HTML. */
const isRsc = (request, url) => url.searchParams.has("_rsc") || request.headers.get("RSC") === "1";

const isPaperFile = (url) => url.pathname.startsWith("/pdfs/") || url.pathname.startsWith("/api/paper-pdf/");

const isImmutable = (url) => url.pathname.startsWith("/_next/static/");

const isStaticAsset = (url) =>
  url.pathname.startsWith("/_next/image") ||
  url.pathname.startsWith("/icons/") ||
  url.pathname.startsWith("/images/") ||
  /\.(?:css|js|woff2?|ttf|png|jpe?g|svg|webp|avif|ico)$/i.test(url.pathname);

/* ------------------------------------------------------------------ strategies */

/** Immutable build output: serve from cache, fetch once, keep. */
async function cacheFirst(request, cacheName) {
  const hit = await caches.match(request, { cacheName });
  if (hit) return hit;
  const res = await fetch(request);
  if (cacheable(res)) await put(cacheName, request, res.clone());
  return res;
}

/** Assets that can change between deploys: serve the copy we have, refresh it in the background. */
async function staleWhileRevalidate(request, cacheName) {
  const hit = await caches.match(request, { cacheName });
  const network = fetch(request)
    .then((res) => {
      if (cacheable(res)) put(cacheName, request, res.clone());
      return res;
    })
    .catch(() => null);
  if (hit) return hit;
  const res = await network;
  if (res) return res;
  throw new Error("asset unavailable offline");
}

/**
 * Pages: the network wins when it answers. A cached copy is only used early if the network is
 * slow, and is otherwise the fallback when it fails. Last resort: the offline page.
 */
async function pageStrategy(event) {
  const { request } = event;
  const cached = await caches.match(request, { cacheName: PAGES, ignoreSearch: true });

  const fromNetwork = (async () => {
    const preloaded = event.preloadResponse ? await event.preloadResponse : null;
    const res = preloaded || (await fetch(request));
    if (cacheable(res)) await put(PAGES, request, res.clone());
    return res;
  })();

  if (!cached) {
    // Nothing stored: a slow connection is still a connection, so wait for it.
    try {
      return await fromNetwork;
    } catch {
      return (await caches.match(OFFLINE_URL, { cacheName: SHELL })) || offlineResponse();
    }
  }

  // Stored copy available. Two ways it gets used: the network fails, in which case fall back at
  // once rather than making an offline student watch a spinner for nothing; or the network is
  // merely slow, in which case the timer decides.
  try {
    return await Promise.race([
      fromNetwork.catch(() => cached),
      new Promise((resolve) => setTimeout(() => resolve(cached), 3500)),
    ]);
  } catch {
    return cached;
  }
}

/** Downloaded papers: whatever the student saved, served offline. Never written to here. */
async function paperStrategy(request) {
  const saved = await caches.match(request, { cacheName: PAPERS, ignoreSearch: true });
  if (saved) return saved;
  try {
    return await fetch(request);
  } catch {
    return new Response(
      JSON.stringify({ error: "This paper is not saved on your device, and you are offline." }),
      { status: 504, headers: { "content-type": "application/json" } },
    );
  }
}

function offlineResponse() {
  return new Response(
    "<!doctype html><meta charset=utf-8><title>Offline</title><p>You are offline and this page is not saved on your device.",
    { status: 503, headers: { "content-type": "text/html; charset=utf-8" } },
  );
}

/* ------------------------------------------------------------------ routing */

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Other origins (source PDFs, scan images): straight to the network. Opaque responses are
  // charged against the quota at a padded size, so they are not worth storing.
  if (url.origin !== self.location.origin) return;

  // The institute portal is private: nothing from it is ever stored. A navigation still gets
  // the offline page instead of the browser's error page — that page is part of the precached
  // shell and carries no portal content.
  if (isPrivate(url)) {
    if (request.mode === "navigate") {
      event.respondWith(
        fetch(request).catch(async () => (await caches.match(OFFLINE_URL, { cacheName: SHELL })) || offlineResponse()),
      );
    }
    return;
  }

  // RSC payloads are build- and route-specific. Let them fail offline: Next.js then does a
  // full page load, which this worker can answer from the page cache.
  if (isRsc(request, url)) return;

  if (isPaperFile(url)) {
    event.respondWith(paperStrategy(request));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(pageStrategy(event));
    return;
  }

  if (isImmutable(url)) {
    event.respondWith(cacheFirst(request, ASSETS));
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(staleWhileRevalidate(request, ASSETS));
    return;
  }

  // Everything else (API calls, the manifest): network, with the shell as a fallback.
  event.respondWith(fetch(request).catch(() => caches.match(request, { cacheName: SHELL }).then((r) => r || offlineResponse())));
});
