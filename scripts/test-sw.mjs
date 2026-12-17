// Runs public/sw.js in a stubbed ServiceWorkerGlobalScope and checks its routing rules:
// what is cached, what is deliberately never cached, and how it behaves on a slow or dead
// connection. No test runner and no dependencies — `npm run test:sw`.
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SW_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "sw.js");

/* ---- minimal Cache / CacheStorage ---- */
class FakeCache {
  constructor() { this.map = new Map(); } // key: url string -> Response
  async put(req, res) {
    const url = typeof req === "string" ? new URL(req, "https://x.test").href : req.url;
    if (this.quotaFull) throw new DOMException("quota", "QuotaExceededError");
    this.map.delete(url);
    this.map.set(url, res);
  }
  async match(req, opts = {}) {
    const url = typeof req === "string" ? new URL(req, "https://x.test").href : req.url;
    // A real Cache hands out a fresh body each time; keep the stored one unread.
    if (this.map.has(url)) return this.map.get(url).clone();
    if (opts.ignoreSearch) {
      const base = url.split("?")[0];
      for (const [k, v] of this.map) if (k.split("?")[0] === base) return v.clone();
    }
    return undefined;
  }
  async delete(req, opts = {}) {
    const url = typeof req === "string" ? new URL(req, "https://x.test").href : req.url;
    if (this.map.delete(url)) return true;
    if (opts.ignoreSearch) {
      const base = url.split("?")[0];
      for (const k of [...this.map.keys()]) if (k.split("?")[0] === base) { this.map.delete(k); return true; }
    }
    return false;
  }
  async keys() { return [...this.map.keys()].map((u) => new Request(u)); }
}

class FakeCaches {
  constructor() { this.caches = new Map(); }
  async open(name) {
    if (!this.caches.has(name)) this.caches.set(name, new FakeCache());
    return this.caches.get(name);
  }
  async keys() { return [...this.caches.keys()]; }
  async delete(name) { return this.caches.delete(name); }
  async match(req, opts = {}) {
    if (opts.cacheName) {
      const c = this.caches.get(opts.cacheName);
      return c ? c.match(req, opts) : undefined;
    }
    for (const c of this.caches.values()) {
      const hit = await c.match(req, opts);
      if (hit) return hit;
    }
    return undefined;
  }
}

/* ---- load the worker ---- */
function loadWorker({ fetchImpl }) {
  const listeners = {};
  const self = {
    location: new URL("https://x.test/sw.js?v=build7"),
    addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); },
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
    registration: { navigationPreload: null },
  };
  const ctx = {
    self, caches: new FakeCaches(), fetch: fetchImpl,
    Response, Request, Headers, URL, DOMException,
    setTimeout, clearTimeout, console, Promise, JSON, Error, Date, Math, Number, String, Object, Array, Set, Map,
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(SW_PATH, "utf8"), ctx, { filename: "sw.js" });
  return { listeners, ctx, self };
}

/* ---- a fetch event the worker can answer ---- */
function fireFetch(listeners, request, { preload = null } = {}) {
  let responded = null;
  const event = {
    request,
    preloadResponse: preload,
    respondWith: (p) => { responded = p; },
    waitUntil: () => {},
  };
  for (const fn of listeners.fetch ?? []) fn(event);
  return responded; // null means "not handled": the request goes to the network untouched
}

/* ---- assertions ---- */
let failures = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "  ok  " : "FAIL  "}${name}${cond ? "" : "  <- " + extra}`);
  if (!cond) failures++;
};

const nav = (url) => new Request(url, { headers: { accept: "text/html" } });
// Request() cannot set mode:"navigate"; fake the field the worker reads.
const navigate = (url) => { const r = nav(url); Object.defineProperty(r, "mode", { value: "navigate" }); return r; };
const basic = (body, init) => { const r = new Response(body, init); Object.defineProperty(r, "type", { value: "basic" }); return r; };

async function run() {
  /* 1. install precaches the offline page */
  {
    const { listeners, ctx } = loadWorker({ fetchImpl: async (u) => basic(`<html>${u}</html>`, { status: 200 }) });
    let done;
    const ev = { waitUntil: (p) => { done = p; } };
    for (const fn of listeners.install ?? []) fn(ev);
    await done;
    const shell = await ctx.caches.open("ptp-shell-build7");
    check("install precaches /offline", !!(await shell.match("/offline")));
    check("install precaches the manifest", !!(await shell.match("/manifest.webmanifest")));
    check("install precaches the downloads screen", !!(await shell.match("/student/downloads")));
    const pages = await ctx.caches.open("ptp-pages-build7");
    check("a precached page is reachable by ordinary navigation", !!(await pages.match("/student/downloads")));
    check("the manifest is not put in the page cache", !(await pages.match("/manifest.webmanifest")));
  }

  /* 2. install survives a precache entry that 404s */
  {
    const { listeners, ctx } = loadWorker({
      fetchImpl: async (u) => (String(u).includes("manifest") ? new Response("nope", { status: 404 }) : basic("<html>", { status: 200 })),
    });
    let done;
    for (const fn of listeners.install ?? []) fn({ waitUntil: (p) => { done = p; } });
    await done.then(() => true, () => false);
    const shell = await ctx.caches.open("ptp-shell-build7");
    check("a 404 in the precache list does not fail the install", !!(await shell.match("/offline")));
  }

  /* 3. activate deletes caches from older builds, keeps papers */
  {
    const { listeners, ctx } = loadWorker({ fetchImpl: async () => basic("x") });
    (await ctx.caches.open("ptp-pages-build6")).put("https://x.test/old", basic("old"));
    (await ctx.caches.open("ptp-papers-v1")).put("https://x.test/p.pdf", basic("pdf"));
    (await ctx.caches.open("some-other-app")).put("https://x.test/z", basic("z"));
    let done;
    for (const fn of listeners.activate ?? []) fn({ waitUntil: (p) => { done = p; } });
    await done;
    const names = await ctx.caches.keys();
    check("activate drops the previous build's page cache", !names.includes("ptp-pages-build6"), names.join());
    check("activate keeps saved papers", names.includes("ptp-papers-v1"), names.join());
    check("activate leaves other apps' caches alone", names.includes("some-other-app"), names.join());
  }

  /* 4. private portal pages are never handled or stored */
  {
    const { listeners, ctx } = loadWorker({ fetchImpl: async () => basic("<html>secret") });
    const portal = await fireFetch(listeners, navigate("https://x.test/login/dashboard/settings"));
    check("the portal is served from the network", (await portal.text()) === "<html>secret");
    check("a portal sub-resource is passed through untouched", fireFetch(listeners, new Request("https://x.test/login/data.json")) === null);
    check("nothing from the portal was cached", (await ctx.caches.keys()).every((n) => !n.startsWith("ptp-pages")));
    for (const c of ctx.caches.caches.values()) {
      for (const res of c.map.values()) check("no portal body in any cache", !(await res.clone().text()).includes("secret"));
    }
    // a public page whose path merely starts with the same letters must still be handled
    check("/logins-elsewhere is still handled", fireFetch(listeners, navigate("https://x.test/logins-elsewhere")) !== null);
  }

  /* 5. RSC payloads bypass the worker */
  {
    const { listeners } = loadWorker({ fetchImpl: async () => basic("rsc") });
    check("?_rsc= bypasses", fireFetch(listeners, new Request("https://x.test/past-papers?_rsc=abc")) === null);
    check("RSC: 1 header bypasses", fireFetch(listeners, new Request("https://x.test/past-papers", { headers: { RSC: "1" } })) === null);
  }

  /* 6. cross-origin requests bypass */
  {
    const { listeners } = loadWorker({ fetchImpl: async () => basic("x") });
    check("other origins bypass", fireFetch(listeners, new Request("https://pastpapers.ilmkidunya.com/a.jpg")) === null);
  }

  /* 7. navigation: online stores the page, offline serves it back */
  {
    let online = true;
    const { listeners, ctx } = loadWorker({
      fetchImpl: async () => { if (!online) throw new TypeError("network"); return basic("<html>papers</html>", { status: 200 }); },
    });
    const res = await fireFetch(listeners, navigate("https://x.test/past-papers/9"));
    check("a visited page is served from the network", (await res.text()) === "<html>papers</html>");
    const pages = await ctx.caches.open("ptp-pages-build7");
    check("the visited page is stored", !!(await pages.match("https://x.test/past-papers/9")));

    online = false;
    const offlineRes = await fireFetch(listeners, navigate("https://x.test/past-papers/9"));
    check("offline, the stored page is served", (await offlineRes.text()) === "<html>papers</html>");
  }

  /* 8. navigation to a page never visited, offline -> the offline page */
  {
    let online = true;
    const { listeners } = loadWorker({
      fetchImpl: async () => { if (!online) throw new TypeError("network"); return basic("<html>offline-page</html>", { status: 200 }); },
    });
    let done;
    for (const fn of listeners.install ?? []) fn({ waitUntil: (p) => { done = p; } });
    await done;
    online = false;
    const res = await fireFetch(listeners, navigate("https://x.test/never/seen"));
    check("an unvisited page falls back to /offline", (await res.text()).includes("offline-page"));

    const portal = await fireFetch(listeners, navigate("https://x.test/login/dashboard"));
    check("the portal offline shows the offline page, not a browser error", (await portal.text()).includes("offline-page"));
  }

  /* 9. a slow network does not look like being offline */
  {
    const { listeners } = loadWorker({
      fetchImpl: async () => new Promise((r) => setTimeout(() => r(basic("<html>slow-but-arrived</html>")), 1200)),
    });
    const t0 = Date.now();
    const res = await fireFetch(listeners, navigate("https://x.test/slow"));
    const ms = Date.now() - t0;
    check("with nothing cached, a slow page is waited for", (await res.text()).includes("slow-but-arrived") && ms >= 1100, `${ms}ms`);
  }

  /* 10. with a cached copy, a stalled network falls back quickly */
  {
    const { listeners, ctx } = loadWorker({ fetchImpl: async () => new Promise(() => {}) }); // never settles
    const pages = await ctx.caches.open("ptp-pages-build7");
    await pages.put("https://x.test/stalled", basic("<html>from-cache</html>"));
    const t0 = Date.now();
    const res = await fireFetch(listeners, navigate("https://x.test/stalled"));
    const ms = Date.now() - t0;
    check("a stalled network falls back to the cache in ~3.5s", (await res.text()).includes("from-cache") && ms > 3000 && ms < 5000, `${ms}ms`);
  }

  /* 10b. offline with a cached copy: fall back at once, not after the timer */
  {
    const { listeners, ctx } = loadWorker({ fetchImpl: async () => { throw new TypeError("network"); } });
    const pages = await ctx.caches.open("ptp-pages-build7");
    await pages.put("https://x.test/dead", basic("<html>from-cache</html>"));
    const t0 = Date.now();
    const res = await fireFetch(listeners, navigate("https://x.test/dead"));
    const ms = Date.now() - t0;
    check("an offline navigation serves the cache immediately", (await res.text()).includes("from-cache") && ms < 500, `${ms}ms`);
  }

  /* 11. papers: served from the saved cache, never written by the worker */
  {
    let online = true;
    const { listeners, ctx } = loadWorker({
      fetchImpl: async () => { if (!online) throw new TypeError("network"); return basic("PDFBYTES", { status: 200 }); },
    });
    const papers = await ctx.caches.open("ptp-papers-v1");
    await papers.put("https://x.test/api/paper-pdf/9/biology/2024/lahore?offline=1", basic("SAVED-PDF"));

    const saved = await fireFetch(listeners, new Request("https://x.test/api/paper-pdf/9/biology/2024/lahore"));
    check("a saved paper is served offline for the plain URL too", (await saved.text()) === "SAVED-PDF");

    const other = await fireFetch(listeners, new Request("https://x.test/pdfs/9/physics/2023/multan.pdf"));
    check("an unsaved paper comes from the network", (await other.text()) === "PDFBYTES");
    check("the worker did not cache it", (await (await ctx.caches.open("ptp-papers-v1")).keys()).length === 1);

    online = false;
    const missing = await fireFetch(listeners, new Request("https://x.test/pdfs/9/physics/2023/multan.pdf"));
    check("an unsaved paper offline gives a clear 504", missing.status === 504);
    check("…with a readable message", (await missing.json()).error.includes("not saved"));
  }

  /* 12. build output is cached and reused */
  {
    let hits = 0;
    const { listeners, ctx } = loadWorker({ fetchImpl: async () => { hits++; return basic("chunk", { status: 200 }); } });
    const url = "https://x.test/_next/static/chunks/main-abc.js";
    await fireFetch(listeners, new Request(url));
    await fireFetch(listeners, new Request(url));
    check("an immutable chunk is fetched once", hits === 1, `${hits} fetches`);
    check("it is kept in the shared asset cache", !!(await (await ctx.caches.open("ptp-assets-v1")).match(url)));
  }

  /* 13. the page cache is bounded */
  {
    const { listeners, ctx } = loadWorker({ fetchImpl: async (req) => basic(`<html>${typeof req === "string" ? req : req.url}</html>`) });
    for (let i = 0; i < 48; i++) await fireFetch(listeners, navigate(`https://x.test/p/${i}`));
    const pages = await ctx.caches.open("ptp-pages-build7");
    const keys = await pages.keys();
    check("the page cache is trimmed to its limit", keys.length === 40, `${keys.length} entries`);
    check("the oldest page was the one dropped", !(await pages.match("https://x.test/p/0")));
    check("the newest page was kept", !!(await pages.match("https://x.test/p/47")));
  }

  /* 14. a full device does not break the response */
  {
    const { listeners, ctx } = loadWorker({ fetchImpl: async () => basic("<html>page</html>") });
    const pages = await ctx.caches.open("ptp-pages-build7");
    pages.quotaFull = true;
    const res = await fireFetch(listeners, navigate("https://x.test/full"));
    check("a quota error still returns the page", (await res.text()) === "<html>page</html>");
  }

  /* 15. a non-200 is not stored */
  {
    const { listeners, ctx } = loadWorker({ fetchImpl: async () => { const r = new Response("not found", { status: 404 }); Object.defineProperty(r, "type", { value: "basic" }); return r; } });
    await fireFetch(listeners, navigate("https://x.test/missing"));
    const pages = await ctx.caches.open("ptp-pages-build7");
    check("a 404 page is not cached", (await pages.keys()).length === 0);
  }

  /* 15b. one activation model: the worker activates itself, with no handshake left over */
  {
    const { listeners } = loadWorker({ fetchImpl: async () => basic("x") });
    check("no leftover skip-waiting message handler", !(listeners.message ?? []).length);
  }

  /* 16. POSTs are never touched */
  {
    const { listeners } = loadWorker({ fetchImpl: async () => basic("x") });
    check("a POST bypasses the worker", fireFetch(listeners, new Request("https://x.test/api/x", { method: "POST" })) === null);
  }

  console.log(failures ? `\n${failures} failing check(s)` : "\nall checks passed");
  process.exit(failures ? 1 : 0);
}

run();
