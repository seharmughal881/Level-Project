#!/usr/bin/env node
/**
 * Collects *solved* past-paper compilations (PDF) for Punjab boards from two sites that publish
 * them openly: zahidenotes.com (Google-Drive hosted PDFs) and pakcity.org (direct PDF download).
 *
 *   node scripts/scrape/solved.mjs   → scripts/sources/solved-candidates.csv
 *
 * The output is a *candidate* list: class/subject/board are parsed from each post title and every
 * link is probed to confirm it really serves a PDF. Review the file, then copy the rows you accept
 * into scripts/sources/solved.csv.
 */
import path from "node:path";
import { loadTaxonomy, subjectSlug, ROOT } from "../lib/taxonomy.mjs";
import { fetchText, links, pool, probe, title, writeCsv, decode } from "./lib.mjs";

const T = loadTaxonomy();

const SUBJECT_WORDS = [
  ["principles of accounting", "principles-of-accounting"], ["accounting", "principles-of-accounting"], ["principles of economics", "principles-of-economics"],
  ["principles of commerce", "principles-of-commerce"], ["commerce", "principles-of-commerce"], ["business maths", "business-mathematics"], ["business mathematics", "business-mathematics"],
  ["business statistics", "business-statistics"], ["business stats", "business-statistics"], ["banking", "principles-of-banking"], ["commercial geography", "commercial-geography"],
  ["computer science", "computer-science"], ["computer", "computer-science"], ["general science", "general-science"], ["general maths", "general-mathematics"], ["general math", "general-mathematics"],
  ["islamiat elective", "islamiat-elective"], ["islamiyat elective", "islamiat-elective"], ["islamiat ikhtiari", "islamiat-elective"], ["islamiat", "islamiat"], ["islamiyat", "islamiat"],
  ["pak studies", "pak-studies"], ["pak study", "pak-studies"], ["pakistan studies", "pak-studies"], ["tarjuma", "tarjuma-tul-quran"], ["tarjama", "tarjuma-tul-quran"], ["quran", "tarjuma-tul-quran"],
  ["history of pakistan", "pakistan-history"], ["pakistan history", "pakistan-history"], ["history of islam", "islamic-history"], ["islamic history", "islamic-history"],
  ["health and physical education", "physical-education"], ["physical education", "physical-education"], ["home economics", "home-economics"], ["ikhlaqiat", "ikhlaqiat"], ["ethics", "ikhlaqiat"],
  ["biology", "biology"], ["chemistry", "chemistry"], ["physics", "physics"], ["maths", "mathematics"], ["mathematics", "mathematics"], ["math", "mathematics"], ["english", "english"], ["urdu", "urdu"],
  ["punjabi", "punjabi"], ["civics", "civics"], ["education", "education"], ["economics", "economics"], ["statistics", "statistics"], ["sociology", "sociology"], ["psychology", "psychology"],
  ["geography", "geography"], ["arabic", "arabic"], ["persian", "persian"],
];

function classFromTitle(t) {
  const s = t.toLowerCase();
  if (/\b(9th|ninth|class 9|ssc part 1|ssc-i|matric part 1)\b/.test(s)) return 9;
  if (/\b(10th|tenth|class 10|ssc part 2|ssc-ii|matric part 2)\b/.test(s)) return 10;
  if (/\b(11th|1st year|first year|fsc part 1|hssc part 1|inter part 1|class 11)\b/.test(s)) return 11;
  if (/\b(12th|2nd year|second year|fsc part 2|hssc part 2|inter part 2|class 12)\b/.test(s)) return 12;
  return null;
}
function subjectFromTitle(classId, t) {
  const s = t.toLowerCase();
  for (const [w, slug] of SUBJECT_WORDS) if (s.includes(w)) return subjectSlug(T, classId, slug);
  return null;
}
function boardFromTitle(t) {
  const s = t.toLowerCase();
  if (/all (punjab )?boards?|punjab boards?/.test(s)) return "all";
  return T.boardSlugFromName(t) || "all";
}
function yearsFromTitle(t) {
  const ys = [...new Set((t.match(/20[0-2]\d/g) || []).map(Number))].sort();
  if (!ys.length) return "";
  return ys.length === 1 ? String(ys[0]) : `${ys[0]}-${ys[ys.length - 1]}`;
}

async function zahidenotes() {
  const posts = new Map();
  for (const q of ["solved+past+papers", "past+papers+solved", "solved+papers"]) {
    for (let page = 1; page <= 6; page++) {
      const url = `https://www.zahidenotes.com/page/${page}/?s=${q}`;
      const html = await fetchText(url).catch(() => null);
      if (!html) break;
      let n = 0;
      for (const l of links(html, url)) {
        if (/^https:\/\/www\.zahidenotes\.com\/20\d\d\/\d\d\/[^/#?]+\.html$/.test(l.href) && /solved/i.test(l.href + " " + l.text) && /past.?paper/i.test(l.href + " " + l.text)) {
          if (!posts.has(l.href)) { posts.set(l.href, l.text); n++; }
        }
      }
      if (!n && page > 1) break;
    }
  }
  console.error(`zahidenotes: ${posts.size} candidate posts`);
  const rows = [];
  await pool([...posts.keys()], 3, async (post) => {
    const html = await fetchText(post);
    if (!html) return;
    const t = title(html).replace(/\s*-\s*Zahid Notes.*$/i, "").trim();
    const drive = [...new Set(links(html, post).map((l) => l.href).filter((h) => /drive\.google\.com\/(uc\?|file\/d\/|open\?)/.test(h)))];
    const direct = [...new Set(links(html, post).map((l) => l.href).filter((h) => /\.pdf(\?|$)/i.test(h)))];
    const files = drive.map((h) => { const id = (h.match(/[?&]id=([\w-]+)/) || h.match(/\/d\/([\w-]+)/) || [])[1]; return id ? `https://drive.google.com/uc?export=download&id=${id}` : h; }).concat(direct);
    if (!files.length) return;
    const classId = classFromTitle(t);
    const subject = classId ? subjectFromTitle(classId, t) : null;
    for (const f of files) rows.push({ class: classId ?? "", subject: subject ?? "", board: boardFromTitle(t), years: yearsFromTitle(t), title: t, url: f, source: "zahidenotes", page: post });
  });
  return rows;
}

async function pakcity() {
  const rows = [];
  for (const cls of ["9th", "10th", "11th", "12th"]) {
    for (let page = 1; page <= 30; page++) {
      const url = `https://pakcity.org/public/class/${cls}?page=${page}`;
      const html = await fetchText(url).catch(() => null);
      if (!html) break;
      const topics = [...new Set(links(html, url).filter((l) => /\/public\/view-topic\//.test(l.href)).map((l) => l.href))];
      const wanted = topics.filter((h) => /past-paper/.test(h));
      if (!topics.length) break;
      for (const h of wanted) rows.push({ topic: h, cls });
      if (page === 1) console.error(`pakcity ${cls}: page 1 has ${topics.length} topics (${wanted.length} past-paper)`);
    }
  }
  const uniq = [...new Map(rows.map((r) => [r.topic, r])).values()];
  console.error(`pakcity: ${uniq.length} past-paper topics`);
  const out = [];
  await pool(uniq, 3, async ({ topic }) => {
    const html = await fetchText(topic);
    if (!html) return;
    const t = title(html).replace(/\s*\|\s*Pakcity.*$/i, "").trim();
    if (!/solved/i.test(t)) return;
    const dl = links(html, topic).map((l) => l.href).find((h) => /\/public\/topic-download\//.test(h));
    if (!dl) return;
    const classId = classFromTitle(t);
    const subject = classId ? subjectFromTitle(classId, t) : null;
    out.push({ class: classId ?? "", subject: subject ?? "", board: boardFromTitle(t), years: yearsFromTitle(t), title: t, url: dl, source: "pakcity", page: topic });
  });
  return out;
}

async function main() {
  const rows = [...(await zahidenotes()), ...(await pakcity())];
  console.error(`probing ${rows.length} files…`);
  await pool(rows, 4, async (r) => {
    const p = await probe(r.url);
    r.status = p.ok ? (/(pdf|octet-stream)/i.test(p.type) || p.size > 0 ? "pdf" : `ok:${p.type}`) : "dead";
    r.size_mb = p.size ? (p.size / 1048576).toFixed(1) : "";
  });
  rows.sort((a, b) => (a.class || 99) - (b.class || 99) || String(a.subject).localeCompare(String(b.subject)) || a.title.localeCompare(b.title));
  const out = path.join(ROOT, "scripts", "sources", "solved-candidates.csv");
  writeCsv(out, ["class", "subject", "board", "years", "title", "url", "source", "page", "status", "size_mb"], rows);
  console.error(`✓ ${rows.length} candidates → ${path.relative(ROOT, out)}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
