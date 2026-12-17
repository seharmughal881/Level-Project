// Server-side access to the generated manifests. Client components must import from
// "@/lib/papers/model" and "@/lib/papers/taxonomy" instead, so the JSON never ships to the browser.
import manifest from "@/data/papers.json";
import solvedManifest from "@/data/solved.json";
import { BOARDS, SUBJECTS, YEARS, type ClassId, type Subject } from "./taxonomy";
import type { Paper, Solved } from "./model";

export * from "./taxonomy";
export * from "./model";

const PAPERS = manifest.papers as Paper[];
const SOLVED = solvedManifest.solved as Solved[];

export function allPapers(): Paper[] { return PAPERS; }
export function papersFor(classId: ClassId, subject?: string): Paper[] {
  return PAPERS.filter((p) => p.class === classId && (!subject || p.subject === subject));
}
export function findPaper(classId: ClassId, subject: string, year: number, board: string): Paper | undefined {
  return PAPERS.find((p) => p.class === classId && p.subject === subject && p.year === year && p.board === board);
}
export function paperCount(classId: ClassId, subject?: string): number { return papersFor(classId, subject).length; }
export function totalPaperCount(): number { return PAPERS.length; }
export function pdfCount(): number { return PAPERS.filter((p) => p.url).length; }
export function yearRange(): [number, number] {
  if (!PAPERS.length) return [YEARS[YEARS.length - 1], YEARS[0]];
  let lo = Infinity, hi = -Infinity;
  for (const p of PAPERS) { if (p.year < lo) lo = p.year; if (p.year > hi) hi = p.year; }
  return [lo, hi];
}

export function allSolved(): Solved[] { return SOLVED; }
export function solvedFor(classId: ClassId, subject?: string): Solved[] {
  return SOLVED.filter((s) => s.class === classId && (!subject || s.subject === subject));
}
export function solvedCount(classId?: ClassId): number { return classId ? solvedFor(classId).length : SOLVED.length; }

export interface YearRow {
  year: number;
  cells: { board: (typeof BOARDS)[number]; paper: Paper | null }[];
  available: number;
}
export function yearMatrix(classId: ClassId, subject: string): YearRow[] {
  const list = papersFor(classId, subject);
  const index = new Map(list.map((p) => [`${p.year}/${p.board}`, p]));
  return YEARS.map((year) => {
    const cells = BOARDS.map((board) => ({ board, paper: index.get(`${year}/${board.slug}`) ?? null }));
    return { year, cells, available: cells.filter((c) => c.paper).length };
  });
}

export function subjectsWithCounts(classId: ClassId): (Subject & { count: number; solved: number })[] {
  return SUBJECTS[classId].map((s) => ({ ...s, count: paperCount(classId, s.slug), solved: solvedFor(classId, s.slug).length }));
}

