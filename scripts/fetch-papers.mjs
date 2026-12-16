#!/usr/bin/env node
/**
 * Past-paper ingestion pipeline.
 *
 * Reads every CSV in scripts/sources/ (columns: class,subject,year,board,url[,title]),
 * validates each row against lib/papers/taxonomy.ts, optionally downloads the PDF into
 * public/pdfs/<class>/<subject>/<year>/<board>.pdf, and writes data/papers.json which
 * the site reads at build time.
 *
 *   node scripts/fetch-papers.mjs                 # validate + write manifest (remote URLs kept as-is)
 *   node scripts/fetch-papers.mjs --download      # also download remote PDFs into public/pdfs
 *   node scripts/fetch-papers.mjs --scrape <url>  # list every .pdf link found on a page (helps build a CSV)
 *   node scripts/fetch-papers.mjs --check         # HEAD-check every remote URL and report dead links
 *
 * A row whose url is a local path (starts with "/") is checked against public/.
 * Board names are fuzzy-matched ("D.G Khan Board", "BISE Lahore", "lahore" all work).
 * Subjects may be given as slug or display name (case-insensitive).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCES = path.join(ROOT, "scripts", "sources");
const OUT = path.join(ROOT, "data", "papers.json");
const PUBLIC = path.join(ROOT, "public");

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const DOWNLOAD = flag("--download");
const CHECK = flag("--check");
const SCRAPE_AT = args.indexOf("--scrape");

// ---- taxonomy (kept in sync with lib/papers/taxonomy.ts by importing it through a tiny TS strip) ----
const taxonomy = loadTaxonomy();

function loadTaxonomy() {
  // Minimal TS -> JS strip so this script stays dependency-free.
  const src = fs.readFileSync(path.join(ROOT, "lib", "papers", "taxonomy.ts"), "utf8");
  const js = src
    .replace(/^export type [^\n]*\n/gm, "")
    .replace(/^export interface [\s\S]*?^\}\n/gm, "")
    .replace(/: Record<ClassId, Subject\[\]>/g, "")
    .replace(/: \{ id: ClassId; [^\]]*\}\[\]/g, "")
    .replace(/: Board\[\]/g, "")
    .replace(/: Subject\[\]/g, "")
    .replace(/: number\[\]/g, "")
    .replace(/\(v: unknown\): v is ClassId/g, "(v)")
    .replace(/\(v: string \| number\): ClassId \| null/g, "(v)")
    .replace(/\(id: ClassId\)/g, "(id)")
    .replace(/\(id: ClassId, slug: string\): Subject \| undefined/g, "(id, slug)")
    .replace(/\(slug: string\): Board \| undefined/g, "(slug)")
    .replace(/\(name: string\): string \| null/g, "(name)")
    .replace(/\)!;/g, ");")
    .replace(/^export /gm, "");
  const mod = {};
  new Function(
    "mod",
    js +
      "\nObject.assign(mod,{CLASSES,BOARDS,SUBJECTS,YEARS,FIRST_YEAR,LAST_YEAR,boardSlugFromName,parseClassId});",
  )(mod);
  return mod;
}

function subjectSlug(classId, raw) {
  const list = taxonomy.SUBJECTS[classId];
  const r = String(raw).trim().toLowerCase();
  const hit =
    list.find((s) => s.slug === r) ||
    list.find((s) => s.name.toLowerCase() === r) ||
    list.find((s) => s.urdu && s.urdu === raw.trim()) ||
    list.find((s) => s.name.toLowerCase().replace(/[^a-z]/g, "") === r.replace(/[^a-z]/g, ""));
  return hit ? hit.slug : null;
}

// ---- CSV ----
function parseCsv(text) {
  const rows = [];
  let cur = [], field = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQ = false;
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { cur.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      cur.push(field); field = "";
      if (cur.some((f) => f.trim() !== "")) rows.push(cur);
      cur = [];
    } else field += c;
  }
  cur.push(field);
  if (cur.some((f) => f.trim() !== "")) rows.push(cur);
  return rows;
}

function readSources() {
  if (!fs.existsSync(SOURCES)) return [];
  const files = fs.readdirSync(SOURCES).filter((f) => f.endsWith(".csv")).sort();
  const rows = [];
  for (const f of files) {
    const text = fs.readFileSync(path.join(SOURCES, f), "utf8").replace(/^﻿/, "");
    const parsed = parseCsv(text);
    if (!parsed.length) continue;
    const header = parsed[0].map((h) => h.trim().toLowerCase());
    const idx = (k) => header.indexOf(k);
    const need = ["class", "subject", "year", "board", "url"];
    const missing = need.filter((k) => idx(k) < 0);
    if (missing.length) {
      console.error(`✗ ${f}: missing column(s) ${missing.join(", ")}`);
      process.exitCode = 1;
      continue;
    }
    parsed.slice(1).forEach((r, i) => {
      if (r[0]?.trim().startsWith("#")) return;
      rows.push({
        file: f,
        line: i + 2,
        class: r[idx("class")]?.trim(),
        subject: r[idx("subject")]?.trim(),
        year: r[idx("year")]?.trim(),
        board: r[idx("board")]?.trim(),
        url: r[idx("url")]?.trim(),
        title: idx("title") >= 0 ? r[idx("title")]?.trim() : "",
      });
    });
  }
  return rows;
}

// ---- helpers ----
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function download(url, dest, attempt = 1) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (paper-fetch)" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.subarray(0, 5).toString() !== "%PDF-") {
    if (attempt < 2) { await sleep(500); return download(url, dest, attempt + 1); }
    throw new Error("response is not a PDF");
  }
  fs.writeFileSync(dest, buf);
  return buf.length;
}

async function headOk(url) {
  try {
    const res = await fetch(url, { method: "HEAD", redirect: "follow" });
    if (res.ok) return true;
    const res2 = await fetch(url, { headers: { range: "bytes=0-4" } });
    return res2.ok;
  } catch { return false; }
}

async function scrape(url) {
  const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (paper-fetch)" } });
  const html = await res.text();
  const base = new URL(url);
  const seen = new Set();
  const re = /<a\b[^>]*href=["']([^"']+\.pdf(?:\?[^"']*)?)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  console.log("class,subject,year,board,url,title");
  while ((m = re.exec(html))) {
    const href = new URL(m[1], base).href;
    if (seen.has(href)) continue;
    seen.add(href);
    const text = m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    const year = (text.match(/20\d\d/) || href.match(/20\d\d/) || [""])[0];
    const board = taxonomy.boardSlugFromName(text) || taxonomy.boardSlugFromName(href) || "";
    console.log(`,,${year},${board},${href},"${text.replace(/"/g, '""')}"`);
  }
  console.error(`\n${seen.size} PDF link(s) found. Fill in the class/subject columns and save under scripts/sources/.`);
}

// ---- main ----
async function main() {
  if (SCRAPE_AT >= 0) {
    const url = args[SCRAPE_AT + 1];
    if (!url) { console.error("usage: --scrape <url>"); process.exit(1); }
    return scrape(url);
  }

  const rows = readSources();
  const papers = [];
  const seen = new Map();
  let errors = 0;

  for (const r of rows) {
    const where = `${r.file}:${r.line}`;
    const classId = taxonomy.parseClassId(r.class);
    if (!classId) { console.error(`✗ ${where}: bad class "${r.class}"`); errors++; continue; }
    const subject = subjectSlug(classId, r.subject);
    if (!subject) { console.error(`✗ ${where}: unknown subject "${r.subject}" for class ${classId}`); errors++; continue; }
    const year = parseInt(r.year, 10);
    if (!(year >= taxonomy.FIRST_YEAR && year <= taxonomy.LAST_YEAR)) { console.error(`✗ ${where}: year "${r.year}" outside ${taxonomy.FIRST_YEAR}-${taxonomy.LAST_YEAR}`); errors++; continue; }
    const board = taxonomy.boardSlugFromName(r.board);
    if (!board) { console.error(`✗ ${where}: unknown board "${r.board}"`); errors++; continue; }
    if (!r.url) { console.error(`✗ ${where}: empty url`); errors++; continue; }

    const key = `${classId}/${subject}/${year}/${board}`;
    if (seen.has(key)) { console.warn(`! ${where}: duplicate of ${seen.get(key)} (${key}) – later row wins`); }
    seen.set(key, where);

    let url = r.url;
    const canonical = `/pdfs/${classId}/${subject}/${year}/${board}.pdf`;
    const isLocal = url.startsWith("/");

    if (isLocal) {
      if (!fs.existsSync(path.join(PUBLIC, url))) { console.error(`✗ ${where}: local file not found public${url}`); errors++; continue; }
    } else if (DOWNLOAD) {
      const dest = path.join(PUBLIC, canonical);
      if (fs.existsSync(dest)) {
        url = canonical;
      } else {
        try {
          const bytes = await download(url, dest);
          console.log(`↓ ${key}  ${(bytes / 1024 / 1024).toFixed(1)} MB`);
          url = canonical;
          await sleep(200);
        } catch (e) {
          console.error(`✗ ${where}: download failed (${e.message}) – keeping remote url`);
        }
      }
    } else if (CHECK) {
      const ok = await headOk(url);
      if (!ok) { console.error(`✗ ${where}: dead link ${url}`); errors++; }
    }

    papers.push({ class: classId, subject, year, board, url, ...(r.title ? { title: r.title } : {}) });
  }

  // de-duplicate (later wins), sort
  const byKey = new Map();
  for (const p of papers) byKey.set(`${p.class}/${p.subject}/${p.year}/${p.board}`, p);
  const out = [...byKey.values()].sort(
    (a, b) => a.class - b.class || a.subject.localeCompare(b.subject) || b.year - a.year || a.board.localeCompare(b.board),
  );

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), count: out.length, papers: out }, null, 2) + "\n");

  const local = out.filter((p) => p.url.startsWith("/")).length;
  console.log(`\n✓ wrote data/papers.json  (${out.length} papers: ${local} local, ${out.length - local} remote)`);
  if (errors) { console.error(`${errors} row(s) rejected`); process.exitCode = 1; }
}

main().catch((e) => { console.error(e); process.exit(1); });
