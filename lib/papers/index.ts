import manifest from "@/data/papers.json";
import {
  BOARDS,
  CLASSES,
  SUBJECTS,
  YEARS,
  getBoard,
  getSubject,
  type ClassId,
  type Subject,
} from "./taxonomy";

export * from "./taxonomy";

export interface Paper {
  class: ClassId;
  subject: string;
  year: number;
  board: string;
  url: string;
  title?: string;
}

const PAPERS = manifest.papers as Paper[];

export function allPapers(): Paper[] {
  return PAPERS;
}

export function papersFor(classId: ClassId, subject?: string): Paper[] {
  return PAPERS.filter((p) => p.class === classId && (!subject || p.subject === subject));
}

export function paperCount(classId: ClassId, subject?: string): number {
  return papersFor(classId, subject).length;
}

export function totalPaperCount(): number {
  return PAPERS.length;
}

export interface YearRow {
  year: number;
  /** One cell per board, in BOARDS order; null when no paper is available yet. */
  cells: { board: (typeof BOARDS)[number]; paper: Paper | null }[];
  available: number;
}

/** Every year from newest to oldest, every board, with the paper (or null) in each cell. */
export function yearMatrix(classId: ClassId, subject: string): YearRow[] {
  const list = papersFor(classId, subject);
  const index = new Map(list.map((p) => [`${p.year}/${p.board}`, p]));
  return YEARS.map((year) => {
    const cells = BOARDS.map((board) => ({ board, paper: index.get(`${year}/${board.slug}`) ?? null }));
    return { year, cells, available: cells.filter((c) => c.paper).length };
  });
}

/** Subjects of a class with their paper counts, grouped by `group`. */
export function subjectsWithCounts(classId: ClassId): (Subject & { count: number })[] {
  return SUBJECTS[classId].map((s) => ({ ...s, count: paperCount(classId, s.slug) }));
}

export function groupSubjects<T extends Subject>(subjects: T[]): { group: string; subjects: T[] }[] {
  const order: string[] = [];
  const map = new Map<string, T[]>();
  for (const s of subjects) {
    const g = s.group ?? "Other";
    if (!map.has(g)) { map.set(g, []); order.push(g); }
    map.get(g)!.push(s);
  }
  return order.map((group) => ({ group, subjects: map.get(group)! }));
}

export function paperLabel(p: Paper): string {
  const cls = CLASSES.find((c) => c.id === p.class)?.label ?? `${p.class}`;
  const subj = getSubject(p.class, p.subject)?.name ?? p.subject;
  const board = getBoard(p.board)?.name ?? p.board;
  return `${cls} ${subj} – ${board} ${p.year}`;
}

export function paperFileName(p: Paper): string {
  const subj = getSubject(p.class, p.subject)?.name ?? p.subject;
  const board = getBoard(p.board)?.name ?? p.board;
  return `${p.class}th_${subj}_${board}_${p.year}.pdf`.replace(/[^\w.\-]+/g, "_");
}

export function isLocal(p: Paper): boolean {
  return p.url.startsWith("/");
}
