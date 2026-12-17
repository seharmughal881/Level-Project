// Client-safe search over the compact index written by scripts/fetch-papers.mjs
// (data/search-index.json: [class, subject, year, board, kind] per paper, ~22 KB gzipped).
// The index is loaded lazily so it only ships to pages that search.
import { BOARDS, CLASSES, SUBJECTS, type ClassId } from "./taxonomy";

export type SearchKind = "pdf" | "scan";
export interface SearchHit { class: ClassId; subject: string; year: number; board: string; kind: SearchKind; score: number }
export interface ParsedQuery { classes: ClassId[]; subjects: string[]; years: number[]; boards: string[]; kind?: SearchKind; free: string[] }
export interface SearchResult { query: ParsedQuery; hits: SearchHit[]; total: number }

type Row = [number, string, number, string, number];
let rows: Row[] | null = null;

export async function loadIndex(): Promise<Row[]> {
  if (rows) return rows;
  const mod = await import("@/data/search-index.json");
  rows = (mod.default ?? mod).papers as Row[];
  return rows;
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, " ").replace(/\s+/g, " ").trim();

const CLASS_WORDS: Record<string, ClassId> = {
  "9": 9, "9th": 9, "ninth": 9, "nine": 9, "matric part 1": 9, "matric part i": 9, "ssc 1": 9, "ssc i": 9,
  "10": 10, "10th": 10, "tenth": 10, "ten": 10, "matric part 2": 10, "matric part ii": 10, "ssc 2": 10, "ssc ii": 10, "matric": 10,
  "11": 11, "11th": 11, "eleventh": 11, "inter part 1": 11, "inter part i": 11, "fsc part 1": 11, "fa part 1": 11, "hssc 1": 11, "1st year": 11, "first year": 11,
  "12": 12, "12th": 12, "twelfth": 12, "inter part 2": 12, "inter part ii": 12, "fsc part 2": 12, "fa part 2": 12, "hssc 2": 12, "2nd year": 12, "second year": 12,
};

const SUBJECT_ALIASES: Record<string, string> = {
  maths: "mathematics", math: "mathematics", riazi: "mathematics", bio: "biology", chem: "chemistry", phy: "physics", physic: "physics",
  cs: "computer-science", computer: "computer-science", "computer science": "computer-science", comp: "computer-science", it: "computer-science",
  islamiyat: "islamiat", islamiat: "islamiat", "islamiat lazmi": "islamiat", "islamiyat lazmi": "islamiat", "islamiyat elective": "islamiat-elective", islamic: "islamiat", islamiyaat: "islamiat", "pak study": "pak-studies", "pak studies": "pak-studies",
  "pakistan studies": "pak-studies", "mutala pakistan": "pak-studies", "general math": "general-mathematics", "gen math": "general-mathematics",
  "general science": "general-science", "gen science": "general-science", "home eco": "home-economics", quran: "tarjuma-tul-quran", tarjuma: "tarjuma-tul-quran",
  eng: "english", urdu: "urdu", "urdu lazmi": "urdu", stats: "statistics", stat: "statistics", eco: "economics", "civic": "civics", edu: "education",
};

const BOARD_ALIASES: Record<string, string> = {
  lhr: "lahore", lahore: "lahore", grw: "gujranwala", gujranwala: "gujranwala", fsd: "faisalabad", faisalabad: "faisalabad", lyallpur: "faisalabad",
  mtn: "multan", multan: "multan", sgd: "sargodha", sargodha: "sargodha", rwp: "rawalpindi", rawalpindi: "rawalpindi", pindi: "rawalpindi",
  bwp: "bahawalpur", bahawalpur: "bahawalpur", dgk: "dg-khan", "dg khan": "dg-khan", "d g khan": "dg-khan", "dera ghazi khan": "dg-khan", "dera ghazi": "dg-khan",
  swl: "sahiwal", sahiwal: "sahiwal",
};

function allSubjectSlugs(): Map<string, string> {
  // name / urdu / slug words → slug, across all classes
  const m = new Map<string, string>();
  for (const id of [9, 10, 11, 12] as ClassId[]) {
    for (const s of SUBJECTS[id]) {
      m.set(norm(s.name.replace(/\(.*?\)/g, "")), s.slug);
      m.set(norm(s.name), s.slug);
      m.set(s.slug.replace(/-/g, " "), s.slug);
      if (s.urdu) m.set(norm(s.urdu), s.slug);
    }
  }
  for (const [k, v] of Object.entries(SUBJECT_ALIASES)) m.set(k, v);
  return m;
}
let subjectMap: Map<string, string> | null = null;

/** Pull class, subject, board, year and kind out of free text; whatever is left stays in `free`. */
export function parseQuery(raw: string): ParsedQuery {
  subjectMap ??= allSubjectSlugs();
  let q = ` ${norm(raw)} `;
  const out: ParsedQuery = { classes: [], subjects: [], years: [], boards: [], free: [] };
  const take = (phrase: string) => { const re = new RegExp(`\\s${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s`, "g"); if (!re.test(q)) return false; q = q.replace(re, " "); return true; };

  if (take("pdf")) out.kind = "pdf";
  if (take("scan") || take("scanned") || take("image")) out.kind = "scan";
  for (const y of raw.match(/\b(20[0-3]\d)\b/g) ?? []) { const n = Number(y); if (!out.years.includes(n)) out.years.push(n); take(y); }

  // longest phrases first so "inter part 1" wins over "1"
  const byLen = (a: string, b: string) => b.length - a.length;
  for (const k of Object.keys(CLASS_WORDS).sort(byLen)) if (take(k) && !out.classes.includes(CLASS_WORDS[k])) out.classes.push(CLASS_WORDS[k]);
  for (const k of Object.keys(BOARD_ALIASES).sort(byLen)) if (take(k) && !out.boards.includes(BOARD_ALIASES[k])) out.boards.push(BOARD_ALIASES[k]);
  for (const k of [...subjectMap.keys()].filter(Boolean).sort(byLen)) { const slug = subjectMap.get(k)!; if (take(k) && !out.subjects.includes(slug)) out.subjects.push(slug); }
  take("board"); take("past"); take("paper"); take("papers"); take("class"); take("bise"); take("punjab");
  out.free = q.trim().split(" ").filter(Boolean);
  return out;
}

/** Run a query against the index. Returns at most `limit` hits, newest and PDF first. */
export async function searchPapers(raw: string, limit = 60): Promise<SearchResult> {
  const query = parseQuery(raw);
  const data = await loadIndex();
  const hasFilter = query.classes.length || query.subjects.length || query.years.length || query.boards.length || query.kind || query.free.length;
  if (!hasFilter) return { query, hits: [], total: 0 };

  // Free words that matched nothing act as a prefix filter on subject slug / name.
  const freePrefix = query.free.filter((w) => w.length >= 3);
  const subjectName = (cls: ClassId, slug: string) => SUBJECTS[cls].find((s) => s.slug === slug)?.name.toLowerCase() ?? slug;

  const hits: SearchHit[] = [];
  for (const [c, subject, year, board, kind] of data) {
    const cls = c as ClassId;
    if (query.classes.length && !query.classes.includes(cls)) continue;
    if (query.subjects.length && !query.subjects.includes(subject)) continue;
    if (query.years.length && !query.years.includes(year)) continue;
    if (query.boards.length && !query.boards.includes(board)) continue;
    if (query.kind && (query.kind === "pdf") !== (kind === 1)) continue;
    if (freePrefix.length) {
      const hay = `${subject.replace(/-/g, " ")} ${subjectName(cls, subject)}`;
      if (!freePrefix.every((w) => hay.includes(w))) continue;
    }
    let score = year * 10 + (kind === 1 ? 5 : 0);
    if (query.subjects.includes(subject)) score += 100000;
    hits.push({ class: cls, subject, year, board, kind: kind === 1 ? "pdf" : "scan", score });
  }
  hits.sort((a, b) => b.score - a.score || a.class - b.class || a.subject.localeCompare(b.subject) || a.board.localeCompare(b.board));
  return { query, hits: hits.slice(0, limit), total: hits.length };
}

export const describeQuery = (q: ParsedQuery) =>
  [
    ...q.classes.map((c) => CLASSES.find((x) => x.id === c)?.label ?? `${c}`),
    ...q.subjects.map((s) => s.replace(/-/g, " ")),
    ...q.boards.map((b) => BOARDS.find((x) => x.slug === b)?.name ?? b),
    ...q.years.map(String),
    ...(q.kind ? [q.kind.toUpperCase()] : []),
  ].join(" · ");
