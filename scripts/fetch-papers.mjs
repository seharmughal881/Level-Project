#!/usr/bin/env node
/**
 * Past-paper ingestion pipeline → data/papers.json + data/solved.json
 *
 * Inputs (all under scripts/sources/):
 *   *.csv            unsolved papers as PDF links. Columns: class,subject,year,board,url[,title][,source]
 *                    (several rows may share class/subject/year/board, e.g. Group I and Group II files)
 *   *.json           scanned papers (array of {class,subject,year,board,group,part,medium,image,page,title,source})
 *                    produced by scripts/scrape/ilmkidunya.mjs; used only where no PDF exists for that paper
 *   solved.csv       solved compilations. Columns: class,subject,board,years,title,url,source
 *
 *   node scripts/fetch-papers.mjs             validate + write the manifests
 *   node scripts/fetch-papers.mjs --download  also mirror remote PDFs into public/pdfs/<class>/<subject>/<year>/<board>[-n].pdf
 *   node scripts/fetch-papers.mjs --check     HEAD-check every remote PDF link and report dead ones
 *   node scripts/fetch-papers.mjs --scrape <url>   list the .pdf links on a page as CSV rows
 *
 * Every row is validated against lib/papers/taxonomy.ts; a bad row fails the build.
 */
import fs from "node:fs";
import path from "node:path";
import { loadTaxonomy, subjectSlug, ROOT } from "./lib/taxonomy.mjs";

const SOURCES = path.join(ROOT, "scripts", "sources");
const OUT = path.join(ROOT, "data", "papers.json");
const OUT_SOLVED = path.join(ROOT, "data", "solved.json");
const OUT_STATS = path.join(ROOT, "data", "stats.json");
const OUT_SEARCH = path.join(ROOT, "data", "search-index.json");
const PUBLIC = path.join(ROOT, "public");

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const DOWNLOAD = flag("--download");
const CHECK = flag("--check");
const SCRAPE_AT = args.indexOf("--scrape");
const T = loadTaxonomy();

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

function readCsv(file, need) {
  const text = fs.readFileSync(file, "utf8").replace(/^﻿/, "");
  const parsed = parseCsv(text);
  if (!parsed.length) return [];
  const header = parsed[0].map((h) => h.trim().toLowerCase());
  const missing = need.filter((k) => !header.includes(k));
  if (missing.length) { console.error(`✗ ${path.basename(file)}: missing column(s) ${missing.join(", ")}`); process.exitCode = 1; return []; }
  return parsed.slice(1).filter((r) => !r[0]?.trim().startsWith("#")).map((r, i) => {
    const o = { file: path.basename(file), line: i + 2 };
    header.forEach((h, k) => { o[h] = (r[k] ?? "").trim(); });
    return o;
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (paper-fetch)";

async function download(url, dest, attempt = 1) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const res = await fetch(url, { headers: { "user-agent": UA } });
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
    const res = await fetch(url, { method: "HEAD", redirect: "follow", headers: { "user-agent": UA } });
    if (res.ok) return true;
    const res2 = await fetch(url, { headers: { range: "bytes=0-4", "user-agent": UA } });
    return res2.ok;
  } catch { return false; }
}

async function scrape(url) {
  const res = await fetch(url, { headers: { "user-agent": UA } });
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
    const board = T.boardSlugFromName(text) || T.boardSlugFromName(href) || "";
    console.log(`,,${year},${board},${href},"${text.replace(/"/g, '""')}"`);
  }
  console.error(`\n${seen.size} PDF link(s) found. Fill in the class/subject columns and save under scripts/sources/.`);
}

// ---- validation helpers ----
let errors = 0;
const bad = (where, msg) => { console.error(`✗ ${where}: ${msg}`); errors++; };

function validateKey(r, where) {
  const classId = T.parseClassId(r.class);
  if (!classId) return bad(where, `bad class "${r.class}"`);
  const subject = subjectSlug(T, classId, r.subject);
  if (!subject) return bad(where, `unknown subject "${r.subject}" for class ${classId}`);
  const year = parseInt(r.year, 10);
  if (!(year >= T.FIRST_YEAR && year <= T.LAST_YEAR)) return bad(where, `year "${r.year}" outside ${T.FIRST_YEAR}-${T.LAST_YEAR}`);
  const board = T.boardSlugFromName(r.board);
  if (!board) return bad(where, `unknown board "${r.board}"`);
  return { classId, subject, year, board };
}

const PART_ORDER = ["Objective", "Subjective", "Objective + Subjective", "Paper"];
function pageLabel(s) {
  return [s.group ? `Group ${s.group}` : "", s.part, s.medium].filter(Boolean).join(" · ");
}
function pageSort(a, b) {
  return (a.group || "").localeCompare(b.group || "") || PART_ORDER.indexOf(a.part) - PART_ORDER.indexOf(b.part) || (a.medium || "").localeCompare(b.medium || "");
}

// ---- main ----
async function main() {
  if (SCRAPE_AT >= 0) {
    const url = args[SCRAPE_AT + 1];
    if (!url) { console.error("usage: --scrape <url>"); process.exit(1); }
    return scrape(url);
  }
  const files = fs.existsSync(SOURCES) ? fs.readdirSync(SOURCES).sort() : [];
  const papers = new Map(); // key → paper

  // 1. PDF rows
  for (const f of files.filter((f) => f.endsWith(".csv") && !f.startsWith("solved") && !f.includes("candidates"))) {
    for (const r of readCsv(path.join(SOURCES, f), ["class", "subject", "year", "board", "url"])) {
      const where = `${r.file}:${r.line}`;
      const k = validateKey(r, where);
      if (!k) continue;
      if (!r.url) { bad(where, "empty url"); continue; }
      const isLocal = r.url.startsWith("/");
      if (isLocal && !fs.existsSync(path.join(PUBLIC, r.url))) { bad(where, `local file not found public${r.url}`); continue; }
      const key = `${k.classId}/${k.subject}/${k.year}/${k.board}`;
      const p = papers.get(key) ?? { class: k.classId, subject: k.subject, year: k.year, board: k.board, files: [], source: r.source || (isLocal ? "local" : "remote") };
      if (!p.files.some((x) => x.url === r.url)) p.files.push({ url: r.url, ...(r.title ? { label: r.title } : {}) });
      papers.set(key, p);
    }
  }

  // 2. scanned pages – only where no PDF exists
  let scansUsed = 0, scansSkipped = 0;
  for (const f of files.filter((f) => f.endsWith(".json"))) {
    const list = JSON.parse(fs.readFileSync(path.join(SOURCES, f), "utf8"));
    const grouped = new Map();
    list.forEach((s, i) => {
      const where = `${f}[${i}]`;
      const k = validateKey(s, where);
      if (!k) return;
      const media = s.image || s.pdf;
      if (!/^https:\/\/pastpapers\.ilmkidunya\.com\//.test(media || "")) { bad(where, `unexpected media host ${media}`); return; }
      const key = `${k.classId}/${k.subject}/${k.year}/${k.board}`;
      if (!grouped.has(key)) grouped.set(key, { ...k, pages: [], pdfs: [], source: s.source || "ilmkidunya" });
      (s.pdf ? grouped.get(key).pdfs : grouped.get(key).pages).push(s);
    });
    for (const [key, g] of grouped) {
      if (papers.has(key)) { scansSkipped += g.pages.length + g.pdfs.length; continue; }
      if (g.pdfs.length) {
        // the source publishes recent years as one PDF per part → files[] on the paper
        const files = [...new Map(g.pdfs.map((s) => [s.pdf, s])).values()].sort(pageSort).map((s) => ({ url: s.pdf, label: pageLabel(s) }));
        papers.set(key, { class: g.classId, subject: g.subject, year: g.year, board: g.board, files, source: g.source });
        continue;
      }
      const pages = [...new Map(g.pages.map((s) => [s.image, s])).values()].sort(pageSort)
        .map((s) => ({ label: pageLabel(s), image: s.image, page: s.page }));
      papers.set(key, { class: g.classId, subject: g.subject, year: g.year, board: g.board, pages, source: g.source });
      scansUsed += pages.length;
    }
  }

  // 3. optional mirroring / link check of PDFs
  for (const p of papers.values()) {
    if (!p.files) continue;
    for (let i = 0; i < p.files.length; i++) {
      const fobj = p.files[i];
      if (fobj.url.startsWith("/")) continue;
      if (DOWNLOAD) {
        const canonical = `/pdfs/${p.class}/${p.subject}/${p.year}/${p.board}${p.files.length > 1 ? `-${i + 1}` : ""}.pdf`;
        const dest = path.join(PUBLIC, canonical);
        if (!fs.existsSync(dest)) {
          try { const bytes = await download(fobj.url, dest); console.log(`↓ ${canonical}  ${(bytes / 1048576).toFixed(1)} MB`); await sleep(200); }
          catch (e) { console.error(`✗ download failed ${fobj.url} (${e.message}) – keeping remote url`); continue; }
        }
        fobj.remote = fobj.url; fobj.url = canonical;
      } else if (CHECK) {
        if (!(await headOk(fobj.url))) bad(`${p.class}/${p.subject}/${p.year}/${p.board}`, `dead link ${fobj.url}`);
      }
    }
  }

  // 4. solved compilations
  const solved = [];
  const solvedFile = path.join(SOURCES, "solved.csv");
  if (fs.existsSync(solvedFile)) {
    for (const r of readCsv(solvedFile, ["class", "subject", "board", "title", "url"])) {
      const where = `${r.file}:${r.line}`;
      const classId = T.parseClassId(r.class);
      if (!classId) { bad(where, `bad class "${r.class}"`); continue; }
      const subject = subjectSlug(T, classId, r.subject);
      if (!subject) { bad(where, `unknown subject "${r.subject}" for class ${classId}`); continue; }
      const board = r.board === "" || /^all/i.test(r.board) ? "all" : T.boardSlugFromName(r.board);
      if (!board) { bad(where, `unknown board "${r.board}"`); continue; }
      if (!/^https?:\/\//.test(r.url) && !r.url.startsWith("/")) { bad(where, `bad url "${r.url}"`); continue; }
      let years = null;
      if (r.years) {
        const m = r.years.match(/^(20\d\d)(?:\s*-\s*(20\d\d))?$/);
        if (!m) { bad(where, `years must look like 2019 or 2019-2024, got "${r.years}"`); continue; }
        years = [Number(m[1]), Number(m[2] || m[1])];
      }
      if (CHECK && !(await headOk(r.url))) bad(where, `dead link ${r.url}`);
      solved.push({ class: classId, subject, board, ...(years ? { years } : {}), title: r.title, url: r.url, source: r.source || "" });
    }
  }

  // 5. write
  const out = [...papers.values()].map((p) => {
    const o = { class: p.class, subject: p.subject, year: p.year, board: p.board, source: p.source };
    if (p.files) { o.url = p.files[0].url; if (p.files.length > 1) o.files = p.files; }
    if (p.pages) o.pages = p.pages;
    return o;
  }).sort((a, b) => a.class - b.class || a.subject.localeCompare(b.subject) || b.year - a.year || a.board.localeCompare(b.board));
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), count: out.length, papers: out }) + "\n");
  fs.writeFileSync(OUT_SOLVED, JSON.stringify({ generatedAt: new Date().toISOString(), count: solved.length, solved }, null, 1) + "\n");

  const pdf = out.filter((p) => p.url).length;
  const years = out.map((p) => p.year);
  // small client-safe summary (the full manifest never ships to the browser)
  const counts = {};
  for (const p of out) { counts[`${p.class}`] = (counts[`${p.class}`] || 0) + 1; counts[`${p.class}/${p.subject}`] = (counts[`${p.class}/${p.subject}`] || 0) + 1; }
  const solvedCounts = {};
  for (const s of solved) { solvedCounts[`${s.class}`] = (solvedCounts[`${s.class}`] || 0) + 1; solvedCounts[`${s.class}/${s.subject}`] = (solvedCounts[`${s.class}/${s.subject}`] || 0) + 1; }
  fs.writeFileSync(OUT_STATS, JSON.stringify({ generatedAt: new Date().toISOString(), papers: out.length, pdf, scanned: out.length - pdf, solved: solved.length, firstYear: out.length ? Math.min(...years) : T.FIRST_YEAR, lastYear: out.length ? Math.max(...years) : T.LAST_YEAR, counts, solvedCounts }, null, 1) + "\n");
  // compact client-side search index: [class, subject, year, board, kind] per paper (kind: 1 = PDF, 0 = scans).
  // Labels are derived in the browser from the taxonomy, so this stays a few KB gzipped.
  const index = out.map((p) => [p.class, p.subject, p.year, p.board, p.url ? 1 : 0]);
  fs.writeFileSync(OUT_SEARCH, JSON.stringify({ generatedAt: new Date().toISOString(), count: index.length, papers: index }) + "\n");
  console.log(`\n✓ data/papers.json: ${out.length} papers (${pdf} PDF, ${out.length - pdf} scanned; ${scansUsed} scan pages used, ${scansSkipped} skipped because a PDF exists)`);
  if (out.length) console.log(`  years ${Math.min(...years)}–${Math.max(...years)}, classes ${[...new Set(out.map((p) => p.class))].join("/")}`);
  console.log(`✓ data/solved.json: ${solved.length} solved compilations`);
  console.log(`✓ data/search-index.json: ${index.length} entries, ${(fs.statSync(OUT_SEARCH).size / 1024).toFixed(0)} KB`);
  if (errors) { console.error(`${errors} row(s) rejected`); process.exitCode = 1; }
}

main().catch((e) => { console.error(e); process.exit(1); });
