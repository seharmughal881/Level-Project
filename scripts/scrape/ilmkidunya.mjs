#!/usr/bin/env node
/**
 * Collects scanned past papers from ilmkidunya.com for the Punjab boards.
 *
 * Phase 1 (`--index`): board × class index pages → subject pages → one line per paper page
 *   (class, subject, year, board, group, part, medium, page url). Written to the cache dir as
 *   ilmkidunya-index.json. Cheap: ~1,000 page loads.
 * Phase 2 (`--images`): opens every paper page that is still needed (no PDF for that
 *   class/subject/year/board in the other sources) and records the scan image URL.
 *   Written to scripts/sources/ilmkidunya.json.
 *
 * Labels are taken from the page's own slug and <title>; nothing is inferred beyond that, and
 * pages whose slug does not state the year, board and subject are reported and skipped.
 */
import fs from "node:fs";
import path from "node:path";
import { loadTaxonomy, subjectSlug, ROOT } from "../lib/taxonomy.mjs";
import { fetchText, links, pool, title, CACHE_DIR } from "./lib.mjs";

const T = loadTaxonomy();
const args = process.argv.slice(2);
const INDEX_OUT = path.join(CACHE_DIR || path.join(ROOT, ".scrape"), "ilmkidunya-index.json");
const OUT = path.join(ROOT, "scripts", "sources", "ilmkidunya.json");

// index slug prefix → board slug; subject pages use "<prefix>-board-<class>-<subject>.aspx"
const BOARD_PREFIX = { lahore: "lahore", gujranwala: "gujranwala", faisalabad: "faisalabad", multan: "multan", sargodha: "sargodha", rawalpindi: "rawalpindi", bahawalpur: "bahawalpur", deraghazikhan: "dg-khan", sahiwal: "sahiwal" };
const CLASSES = { "9th": 9, "10th": 10, "11th": 11, "12th": 12 };

const SUBJECT_ALIASES = {
  "computer": "computer-science", "computer-science": "computer-science", "maths": "mathematics", "math": "mathematics",
  "general-math": "general-mathematics", "general-maths": "general-mathematics", "islamiyat": "islamiat", "islamiat-compulsory": "islamiat",
  "islamiat-lazmi": "islamiat", "islamiat-elective": "islamiat-elective", "islamiat-ikhtiari": "islamiat-elective", "islamiyat-elective": "islamiat-elective",
  "pak-studies": "pak-studies", "pakistan-studies": "pak-studies", "pak-study": "pak-studies", "tarjuma-ul-quran": "tarjuma-tul-quran", "tarjuma-tul-quran": "tarjuma-tul-quran",
  "tarjama-tul-quran": "tarjuma-tul-quran", "ethics": "ikhlaqiat", "ikhlaqiat": "ikhlaqiat", "health-and-physical-education": "physical-education", "physical-education": "physical-education",
  "health-physical-education": "physical-education", "history-of-pakistan": "pakistan-history", "pakistan-history": "pakistan-history", "islamic-history": "islamic-history", "history-of-islam": "islamic-history",
  "principles-of-accounting": "principles-of-accounting", "accounting": "principles-of-accounting", "principles-of-economics": "principles-of-economics", "principles-of-commerce": "principles-of-commerce",
  "commerce": "principles-of-commerce", "business-mathematics": "business-mathematics", "business-maths": "business-mathematics", "business-math": "business-mathematics", "banking": "principles-of-banking",
  "principles-of-banking": "principles-of-banking", "business-statistics": "business-statistics", "commercial-geography": "commercial-geography", "home-economics": "home-economics", "general-science": "general-science",
  "urdu": "urdu", "urdu-compulsory": "urdu", "english": "english", "english-compulsory": "english", "punjabi": "punjabi", "arabic": "arabic", "persian": "persian", "geography": "geography", "economics": "economics",
  "statistics": "statistics", "psychology": "psychology", "sociology": "sociology", "education": "education", "civics": "civics", "fine-arts": "fine-arts", "biology": "biology", "chemistry": "chemistry", "physics": "physics",
  "mathematics": "mathematics", "murghbani": "murghbani", "poultry-farming": "murghbani",
};

function subjectFromPageSlug(classId, slug, prefix, cls) {  // eslint-disable-line no-unused-vars
  // "lahore-board-9th-biology-english-medium" → "biology"
  let s = slug.replace(new RegExp(`^${prefix}-board-${cls}-`), "").replace(/-(english|urdu)-medium$/, "");
  const alias = SUBJECT_ALIASES[s] || s;
  return subjectSlug(T, classId, alias);
}

// Most specific first. Checked against the slug with "-urdu-medium"/"-english-medium" removed.
const SLUG_SUBJECTS = [
  [/general-?math/, "general-mathematics"], [/business-?math/, "business-mathematics"], [/math/, "mathematics"],
  [/islamiat-elective|islamiyat-elective|islamiat-ikhtiari|islamiyat-ikhtiari|islamiatelective/, "islamiat-elective"], [/islamiat|islamiyat|islamic-studies/, "islamiat"],
  [/islamic-history|history-of-islam|tareekh-e-islam/, "islamic-history"], [/pakistan-history|history-of-pakistan/, "pakistan-history"],
  [/pak-?stud|pakistan-stud|mutalia/, "pak-studies"], [/tarjuma|tarjama|quran/, "tarjuma-tul-quran"],
  [/health-and-physical-education|health-physical-education|physical-education|hpe/, "physical-education"], [/home-economics/, "home-economics"],
  [/commercial-geography/, "commercial-geography"], [/geography/, "geography"], [/business-statistics|business-stats/, "business-statistics"], [/statistic/, "statistics"],
  [/principles?-of-accounting|accounting/, "principles-of-accounting"], [/principles?-of-economics/, "principles-of-economics"], [/principles?-of-commerce|commerce/, "principles-of-commerce"],
  [/principles?-of-banking|banking/, "principles-of-banking"], [/economics/, "economics"], [/computer/, "computer-science"], [/general-science/, "general-science"],
  [/biology/, "biology"], [/chemistry/, "chemistry"], [/physics/, "physics"], [/english/, "english"], [/urdu/, "urdu"], [/punjabi/, "punjabi"], [/arabic/, "arabic"], [/persian|farsi/, "persian"],
  [/civics/, "civics"], [/sociology/, "sociology"], [/psychology/, "psychology"], [/education/, "education"], [/ethics|ikhlaqiat|akhlaqiat/, "ikhlaqiat"], [/fine-arts/, "fine-arts"], [/murghbani|poultry/, "murghbani"],
];
function subjectFromPaperSlug(slug) {
  const s = slug.toLowerCase().replace(/-?(urdu|english)-?med(iu|ui)m/g, "").replace(/past-papers?-?/, "");
  for (const [re, subj] of SLUG_SUBJECTS) if (re.test(s)) return subj;
  return null;
}

/** Parse a paper-page slug like "past-paper-2024-lahore-board-class-9th-biology-group-i-objective-english-medium-111774". */
function parsePaperSlug(slug, classId, boardSlug, subject) {
  const s = slug.toLowerCase();
  const year = (s.match(/(?:^|-)((?:20)\d\d)(?:-|$)/) || [])[1];
  if (!year) return null;
  const group = /group-?\(?(i{1,2}|1|2|a|b)\)?(?:-|$)/.exec(s);
  const g = group ? ({ i: "I", "1": "I", a: "I", ii: "II", "2": "II", b: "II" })[group[1]] : "";
  const parts = [];
  if (/objective/.test(s)) parts.push("Objective");
  if (/subjective/.test(s)) parts.push("Subjective");
  const medium = /english-medium/.test(s) ? "English Medium" : /urdu-medium/.test(s) ? "Urdu Medium" : "";
  // sanity: the slug must mention the board (prefix words) and the class
  const boardWord = { "dg-khan": "(dg-khan|dgkhan|d-g-khan|dera-ghazi-khan|deraghazikhan)" }[boardSlug] || boardSlug;
  if (!new RegExp(boardWord).test(s)) return null;
  const clsWord = { 9: "(9th|ix)", 10: "(10th|x-)", 11: "(11th|1st-year|fa-fsc-part-1|inter-part-1)", 12: "(12th|2nd-year|fa-fsc-part-2|inter-part-2)" }[classId];
  if (!new RegExp(clsWord).test(s)) return null;
  // the listing also links papers of other subjects; keep only the page's own subject
  if (subjectFromPaperSlug(s) !== subject) return null;
  return { year: Number(year), group: g, part: parts.join(" + ") || "Paper", medium };
}

async function indexPhase() {
  const papers = [];
  const problems = [];
  const subjectPages = [];
  for (const [prefix, boardSlug] of Object.entries(BOARD_PREFIX)) {
    for (const [cls, classId] of Object.entries(CLASSES)) {
      const url = `https://www.ilmkidunya.com/past_papers/${prefix}${cls}-past-papers.aspx`;
      const html = await fetchText(url);
      if (!html) { problems.push(`no index ${url}`); continue; }
      const re = new RegExp(`https://www\\.ilmkidunya\\.com/past_papers/${prefix === "deraghazikhan" ? "dgkhan" : prefix}-board-${cls}-[a-z0-9-]+\\.aspx`, "g");
      const pages = [...new Set((html.match(re) || []))];
      const bp = prefix === "deraghazikhan" ? "dgkhan" : prefix;
      for (const p of pages) {
        const slug = p.split("/").pop().replace(/\.aspx$/, "");
        const subject = subjectFromPageSlug(classId, slug, bp, cls);
        if (!subject) { problems.push(`unmapped subject page ${p}`); continue; }
        subjectPages.push({ url: p, classId, boardSlug, subject });
      }
      console.error(`${boardSlug} ${cls}: ${pages.length} subject pages`);
    }
  }
  await pool(subjectPages, 4, async ({ url, classId, boardSlug, subject }) => {
    const html = await fetchText(url);
    if (!html) { problems.push(`404 ${url}`); return; }
    const hrefs = [...new Set(links(html, url).map((l) => l.href).filter((h) => /\/past_papers\/[a-z0-9()-]+-\d{3,7}\.aspx$/i.test(h)))];
    let n = 0;
    for (const h of hrefs) {
      const slug = h.split("/").pop().replace(/\.aspx$/, "");
      const meta = parsePaperSlug(slug, classId, boardSlug, subject);
      if (!meta) continue; // belongs to another board/class/listing widget
      papers.push({ class: classId, subject, board: boardSlug, ...meta, page: h });
      n++;
    }
    console.error(`  ${classId}/${subject}/${boardSlug}: ${n} paper pages`);
  });
  // de-dup by page url
  const byPage = new Map(papers.map((p) => [p.page, p]));
  const list = [...byPage.values()];
  fs.mkdirSync(path.dirname(INDEX_OUT), { recursive: true });
  fs.writeFileSync(INDEX_OUT, JSON.stringify(list, null, 1));
  console.error(`\n✓ ${list.length} paper pages indexed → ${INDEX_OUT}`);
  if (problems.length) { console.error(`${problems.length} problems:`); problems.slice(0, 40).forEach((p) => console.error("  " + p)); }
}

async function imagesPhase() {
  const list = JSON.parse(fs.readFileSync(INDEX_OUT, "utf8"));
  // Keys already served as PDFs from other sources are skipped.
  const covered = new Set();
  const srcDir = path.join(ROOT, "scripts", "sources");
  for (const f of fs.readdirSync(srcDir).filter((f) => f.endsWith(".csv"))) {
    const lines = fs.readFileSync(path.join(srcDir, f), "utf8").split(/\r?\n/).slice(1);
    for (const l of lines) { const c = l.split(","); if (c.length >= 4) covered.add(`${c[0]}/${c[1]}/${c[2]}/${c[3]}`); }
  }
  const onlyYears = (args.find((a) => a.startsWith("--years=")) || "").slice(8);
  const yearOk = (y) => !onlyYears || onlyYears.split(",").some((r) => { const [a, b] = r.split("-").map(Number); return b ? y >= a && y <= b : y === a; });
  const needed = list.filter((p) => !covered.has(`${p.class}/${p.subject}/${p.year}/${p.board}`) && yearOk(p.year) && p.year >= T.FIRST_YEAR && p.year <= T.LAST_YEAR);
  console.error(`${needed.length} of ${list.length} paper pages needed (others already have a PDF)`);
  const existing = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : [];
  const have = new Map(existing.map((e) => [e.page, e]));
  let done = 0, failed = 0;
  const partial = [];
  const failures = [];
  // V8 keeps the whole page alive behind any substring taken from it; copy the few bytes we keep.
  const flat = (s) => (s == null ? s : Buffer.from(String(s), "utf8").toString("utf8"));
  const save = (list) => {
    const all = new Map(list.map((e) => [e.page, e]));
    const out = [...all.values()].sort((a, b) => a.class - b.class || a.subject.localeCompare(b.subject) || b.year - a.year || a.board.localeCompare(b.board) || a.page.localeCompare(b.page));
    fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
    return out;
  };
  const results = await pool(needed, 3, async (p) => {
    if (have.has(p.page)) return have.get(p.page);
    try {
      const html = await fetchText(p.page);
      if (!html) { failed++; return null; }
      // file names may contain spaces → take the whole quoted attribute, then encode
      const rawImg = (html.match(/(?:src|href)=["'](https:\/\/pastpapers\.ilmkidunya\.com\/[^"']+\.(?:jpe?g|png|gif))["']/i) || [])[1];
      const img = rawImg ? encodeURI(flat(rawImg)) : null;
      const pdf = img ? null : flat((html.match(/<iframe[^>]+src="(https:\/\/pastpapers\.ilmkidunya\.com\/[^"]+\.pdf)"/i) || [])[1]);
      if (!img && !pdf) { failed++; failures.push(p.page); return null; }
      done++;
      if (done % 200 === 0) console.error(`  ${done} images…`);
      const rec = { ...p, title: flat(title(html).replace(/\s*[-|].*ilmkidunya.*$/i, "").trim()), ...(img ? { image: img } : { pdf: encodeURI(pdf) }), source: "ilmkidunya" };
      partial.push(rec);
      if (partial.length % 500 === 0) save([...existing, ...partial]);
      return rec;
    } catch { failed++; failures.push(p.page); return null; }
  });
  const out = save([...existing, ...results.filter(Boolean)]);
  if (failures.length) fs.writeFileSync(OUT.replace(/\.json$/, "-failed.txt"), failures.join("\n") + "\n");
  console.error(`\n✓ ${out.length} scans → ${path.relative(ROOT, OUT)}  (${done} new, ${failed} failed)`);
}

if (args.includes("--index")) indexPhase().catch((e) => { console.error(e); process.exit(1); });
else if (args.includes("--images")) imagesPhase().catch((e) => { console.error(e); process.exit(1); });
else { console.error("usage: ilmkidunya.mjs --index | --images [--years=2005-2017,2025-2026]"); process.exit(1); }
