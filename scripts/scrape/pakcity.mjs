#!/usr/bin/env node
/**
 * pakcity.org publishes solved past-paper compilations as direct PDF downloads. Its sitemap lists
 * every topic; this script keeps the past-paper topics whose own title says "solved", records the
 * download link and parses class/subject/board/years from the title.
 *
 *   node scripts/scrape/pakcity.mjs → scripts/sources/pakcity-candidates.csv (review, then merge into solved.csv)
 */
import path from "node:path";
import { loadTaxonomy, subjectSlug, ROOT } from "../lib/taxonomy.mjs";
import { fetchText, links, pool, probe, title, writeCsv } from "./lib.mjs";

const T = loadTaxonomy();
const WORDS = [
  ["principles of accounting", "principles-of-accounting"], ["accounting", "principles-of-accounting"], ["principles of economics", "principles-of-economics"],
  ["principles of commerce", "principles-of-commerce"], ["commerce", "principles-of-commerce"], ["business math", "business-mathematics"], ["business statistics", "business-statistics"],
  ["banking", "principles-of-banking"], ["commercial geography", "commercial-geography"], ["computer", "computer-science"], ["general science", "general-science"],
  ["general math", "general-mathematics"], ["islamiat elective", "islamiat-elective"], ["islamiyat elective", "islamiat-elective"], ["islamiat ikhtiari", "islamiat-elective"],
  ["islamiat", "islamiat"], ["islamiyat", "islamiat"], ["mutalia pakistan", "pak-studies"], ["pak stud", "pak-studies"], ["pakistan stud", "pak-studies"], ["tarjuma", "tarjuma-tul-quran"],
  ["quran", "tarjuma-tul-quran"], ["history of pakistan", "pakistan-history"], ["islamic history", "islamic-history"], ["physical education", "physical-education"],
  ["home economics", "home-economics"], ["ikhlaqiat", "ikhlaqiat"], ["ethics", "ikhlaqiat"], ["biology", "biology"], ["chemistry", "chemistry"], ["physics", "physics"],
  ["math", "mathematics"], ["english", "english"], ["urdu", "urdu"], ["punjabi", "punjabi"], ["civics", "civics"], ["education", "education"], ["economics", "economics"],
  ["statistics", "statistics"], ["sociology", "sociology"], ["psychology", "psychology"], ["geography", "geography"],
];
const cls = (s) => /\b(9th|ninth|class 9)\b/i.test(s) ? 9 : /\b(10th|tenth|class 10)\b/i.test(s) ? 10 : /\b(11th|1st year|first year|class 11)\b/i.test(s) ? 11 : /\b(12th|2nd year|second year|class 12)\b/i.test(s) ? 12 : null;
const subj = (c, s) => { const l = s.toLowerCase(); for (const [w, slug] of WORDS) if (l.includes(w)) return subjectSlug(T, c, slug); return null; };
const board = (s) => /all (punjab )?boards?|punjab boards?/i.test(s) ? "all" : T.boardSlugFromName(s) || "all";
const years = (s) => { const ys = [...new Set((s.match(/20[0-2]\d/g) || []).map(Number))].sort(); return ys.length ? (ys.length === 1 ? String(ys[0]) : `${ys[0]}-${ys.at(-1)}`) : ""; };

async function main() {
  const xml = await fetchText("https://pakcity.org/sitemap.xml");
  const topics = [...new Set((xml.match(/https:\/\/pakcity\.org\/public\/view-topic\/[^<\s]+/g) || []))].filter((u) => /past-?paper/i.test(u));
  console.error(`${topics.length} past-paper topics in sitemap`);
  const rows = [];
  await pool(topics, 3, async (t) => {
    const html = await fetchText(t);
    if (!html) return;
    const tt = title(html).replace(/\s*\|\s*Pakcity.*$/i, "").trim();
    const dl = links(html, t).map((l) => l.href).find((h) => /\/public\/topic-download\//.test(h));
    const c = cls(tt);
    rows.push({ class: c ?? "", subject: c ? subj(c, tt) ?? "" : "", board: board(tt), years: years(tt), solved: /solved/i.test(tt) ? "yes" : "no", title: tt, url: dl ?? "", source: "pakcity", page: t });
  });
  await pool(rows.filter((r) => r.url), 3, async (r) => { const p = await probe(r.url); r.status = p.ok ? (/pdf/i.test(p.type) ? "pdf" : `ok:${p.type}`) : "dead"; r.size_mb = p.size ? (p.size / 1048576).toFixed(1) : ""; });
  rows.sort((a, b) => (b.solved === "yes") - (a.solved === "yes") || (a.class || 99) - (b.class || 99) || a.title.localeCompare(b.title));
  const out = path.join(ROOT, "scripts", "sources", "pakcity-candidates.csv");
  writeCsv(out, ["class", "subject", "board", "years", "solved", "title", "url", "source", "page", "status", "size_mb"], rows);
  console.error(`✓ ${rows.length} topics (${rows.filter((r) => r.solved === "yes").length} solved) → ${path.relative(ROOT, out)}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
