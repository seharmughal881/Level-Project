// Shared helpers for the source scrapers: polite cached fetching, a small concurrency pool,
// HTML text helpers and CSV output.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36 PakTestPro-archive/1.0";
export const CACHE_DIR = process.env.SCRAPE_CACHE || "";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cachePath(url) {
  return path.join(CACHE_DIR, crypto.createHash("sha1").update(url).digest("hex") + ".html");
}

/** GET a page as text. Cached on disk when SCRAPE_CACHE is set. Retries transient failures. */
export async function fetchText(url, { retries = 3, delay = 150 } = {}) {
  if (CACHE_DIR) {
    const p = cachePath(url);
    if (fs.existsSync(p)) return fs.readFileSync(p, "utf8");
  }
  let lastErr;
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html,*/*" }, redirect: "follow" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (CACHE_DIR) { fs.mkdirSync(CACHE_DIR, { recursive: true }); fs.writeFileSync(cachePath(url), text); }
      await sleep(delay);
      return text;
    } catch (e) {
      lastErr = e;
      await sleep(500 * (i + 1));
    }
  }
  throw new Error(`${url}: ${lastErr?.message}`);
}

/** HEAD (falling back to a 0-4 byte range GET); returns {ok, type, size}. */
export async function probe(url) {
  try {
    let res = await fetch(url, { method: "HEAD", redirect: "follow", headers: { "user-agent": UA } });
    if (!res.ok) res = await fetch(url, { headers: { range: "bytes=0-4", "user-agent": UA }, redirect: "follow" });
    return { ok: res.ok, type: res.headers.get("content-type") || "", size: Number(res.headers.get("content-length") || 0) };
  } catch { return { ok: false, type: "", size: 0 }; }
}

/** Run `fn` over `items` with at most `limit` in flight. */
export async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
    }),
  );
  return out;
}

export function decode(s) {
  return String(s)
    .replace(/&#0*38;|&amp;/g, "&").replace(/&#0*39;|&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&#8211;|&ndash;/g, "-")
    .replace(/&#8217;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
}
export const strip = (html) => decode(String(html).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

export function links(html, base) {
  const out = [];
  const re = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    try { out.push({ href: new URL(decode(m[1]), base).href, text: strip(m[2]) }); } catch { /* ignore */ }
  }
  return out;
}

export function title(html) {
  const m = html.match(/<title>([\s\S]*?)<\/title>/i);
  return m ? strip(m[1]) : "";
}

export function csvCell(v) {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function writeCsv(file, header, rows) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const lines = [header.join(",")].concat(rows.map((r) => header.map((h) => csvCell(r[h])).join(",")));
  fs.writeFileSync(file, lines.join("\n") + "\n");
}
