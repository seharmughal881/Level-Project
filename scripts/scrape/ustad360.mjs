#!/usr/bin/env node
/**
 * Collects direct past-paper PDF links from ustad360.com (Punjab boards, classes 9-12, 2018 onward).
 *
 *   node scripts/scrape/ustad360.mjs            → scripts/sources/ustad360.csv
 *
 * Each PDF file name encodes the board and the year, e.g. "Biology-9 (LHR-24).pdf" or
 * "Chemistry-12 BWP-(G1-G2)-18.pdf". The subject comes from the page the link sits on and the
 * class from the folder ("9th Class", "1st Year" …). Anything that does not parse is reported
 * and left out rather than guessed.
 */
import path from "node:path";
import { loadTaxonomy, subjectSlug, ROOT } from "../lib/taxonomy.mjs";
import { fetchText, links, pool, writeCsv, decode } from "./lib.mjs";

const T = loadTaxonomy();
const CLASS_PAGES = {
  9: "https://www.ustad360.com/past-papers/punjab/9th-class/",
  10: "https://www.ustad360.com/past-papers/punjab/10th-class/",
  11: "https://www.ustad360.com/past-papers/punjab/1st-year/",
  12: "https://www.ustad360.com/past-papers/punjab/2nd-year/",
};
const BOARD_CODES = { LHR: "lahore", GUJ: "gujranwala", GRW: "gujranwala", JUG: "gujranwala", FBD: "faisalabad", FSD: "faisalabad", MTN: "multan", MLT: "multan", SGD: "sargodha", SRD: "sargodha", RWP: "rawalpindi", BWP: "bahawalpur", DGK: "dg-khan", SWL: "sahiwal", SHW: "sahiwal" };
const NON_PUNJAB = ["AJK", "FBISE", "FED"];
// ustad360 slug words → taxonomy slug
const SUBJECT_ALIASES = {
  "ethics": "ikhlaqiat", "general-maths": "general-mathematics", "maths": "mathematics", "math": "mathematics",
  "islamiat-ikhtiari": "islamiat-elective", "islamiat-lazmi": "islamiat", "health-physical-education": "physical-education",
  "business-maths": "business-mathematics", "history-of-islam": "islamic-history", "history-of-pakistan": "pakistan-history",
  "banking": "principles-of-banking", "business-stats": "business-statistics", "pak-study": "pak-studies", "pak-studies": "pak-studies",
  "tarjuma-tul-quran": "tarjuma-tul-quran", "computer-science": "computer-science", "general-science": "general-science",
  "home-economics": "home-economics", "principles-of-accounting": "principles-of-accounting", "principles-of-economics": "principles-of-economics",
  "principles-of-commerce": "principles-of-commerce", "commercial-geography": "commercial-geography",
};

function subjectFromPostSlug(classId, slug) {
  // e.g. "9th-class-biology-past-papers-for-all-punjab-boards" → "biology"
  let s = slug
    .replace(/^(matric-|fsc-)?(9th|10th|11th|12th)-class-/, "")
    .replace(/^(1st|2nd)-year-/, "")
    .replace(/^matric-(9th|10th)-class-/, "")
    .replace(/-(up-to-date-)?past-papers.*$/, "")
    .replace(/-punjab-boards.*$/, "")
    .replace(/-pdf.*$/, "");
  s = s.replace(/^islamiat-lazmi-9th-class$/, "islamiat-lazmi").replace(/^tarjuma-tul-quran-9th-class$/, "tarjuma-tul-quran");
  const alias = SUBJECT_ALIASES[s] || s;
  return subjectSlug(T, classId, alias) || null;
}

function parsePdf(href) {
  const name = decodeURIComponent(decode(href)).split("/").pop().replace(/\.pdf$/i, "");
  const folderYear = (decodeURIComponent(href).match(/\/(20\d\d)\//) || [])[1];
  const upper = name.toUpperCase();
  if (NON_PUNJAB.some((c) => new RegExp(`(^|[^A-Z])${c}([^A-Z]|$)`).test(upper))) return { skip: "not a Punjab board" };
  const code = Object.keys(BOARD_CODES).find((c) => new RegExp(`(^|[^A-Z])${c}([^A-Z]|$)`).test(upper));
  // The year folder ("/2023/") is authoritative; the 2-digit suffix in the name ("-23") is only a fallback.
  const yy = (name.match(/[-(]\s?(1[0-9]|2[0-9])\s?\)?\s*(?:\(|$)/) || [])[1];
  const year = folderYear ? Number(folderYear) : yy ? 2000 + Number(yy) : null;
  const groups = /G1.{0,3}G2/i.test(name) ? "Group I + II" : /G1/i.test(name) ? "Group I" : /G2/i.test(name) ? "Group II" : "";
  return { board: code ? BOARD_CODES[code] : null, year, groups, name };
}

async function main() {
  const rows = [];
  const problems = [];
  for (const [classId, url] of Object.entries(CLASS_PAGES)) {
    const html = await fetchText(url);
    const posts = [...new Set(links(html, url).map((l) => l.href).filter((h) => /^https:\/\/www\.ustad360\.com\/[a-z0-9-]+\/$/.test(h) && /past-papers/.test(h) && !/\/past-papers\/|guess|pairing|\/tag\/|\/category\//.test(h)))];
    console.error(`class ${classId}: ${posts.length} subject pages`);
    await pool(posts, 4, async (post) => {
      const slug = post.replace(/^https:\/\/www\.ustad360\.com\//, "").replace(/\/$/, "");
      const subject = subjectFromPostSlug(Number(classId), slug);
      if (!subject) { problems.push(`unmapped subject page: ${post}`); return; }
      const page = await fetchText(post);
      if (!page) { problems.push(`404 ${post}`); return; }
      const pdfs = [...new Set(links(page, post).map((l) => l.href).filter((h) => /\.pdf$/i.test(h) && /wp-content\/uploads/.test(h)))];
      let n = 0;
      for (const href of pdfs) {
        const p = parsePdf(href);
        if (p.skip) continue;
        if (!p.board || !p.year) { problems.push(`unparsed ${href}`); continue; }
        rows.push({ class: classId, subject, year: p.year, board: p.board, url: href, title: p.groups, source: "ustad360" });
        n++;
      }
      console.error(`  ${classId}/${subject}: ${n} pdfs`);
    });
  }
  rows.sort((a, b) => a.class - b.class || a.subject.localeCompare(b.subject) || a.year - b.year || a.board.localeCompare(b.board));
  const out = path.join(ROOT, "scripts", "sources", "ustad360.csv");
  writeCsv(out, ["class", "subject", "year", "board", "url", "title", "source"], rows);
  console.error(`\n✓ ${rows.length} rows → ${path.relative(ROOT, out)}`);
  if (problems.length) { console.error(`\n${problems.length} skipped:`); problems.forEach((p) => console.error("  " + p)); }
}
main().catch((e) => { console.error(e); process.exit(1); });
