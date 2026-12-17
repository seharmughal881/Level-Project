// Client-safe types and helpers for past papers. No data import here: data/papers.json is
// loaded only on the server through lib/papers/index.ts.
import { CLASSES, getBoard, getSubject, type ClassId } from "./taxonomy";

export interface PaperFile { url: string; label?: string; remote?: string }
export interface PaperPage { label: string; image: string; page?: string }

export interface Paper {
  class: ClassId;
  subject: string;
  year: number;
  board: string;
  /** Primary PDF (remote link or a file under /public). Absent for scanned papers. */
  url?: string;
  /** All PDF files when a paper comes in more than one (Group I / Group II …). */
  files?: PaperFile[];
  /** Scanned pages (objective / subjective per group) when no PDF exists. */
  pages?: PaperPage[];
  source?: string;
  title?: string;
}

export interface Solved {
  class: ClassId;
  subject: string;
  /** Board slug or "all" when the compilation covers every Punjab board. */
  board: string;
  /** Inclusive year range covered, when the source states it. */
  years?: [number, number];
  title: string;
  url: string;
  source?: string;
}

export const paperKey = (p: Pick<Paper, "class" | "subject" | "year" | "board">) => `${p.class}/${p.subject}/${p.year}/${p.board}`;

export const hasPdf = (p: Paper) => !!p.url;
export const isLocal = (p: Paper) => !!p.url && p.url.startsWith("/");

/** The paper's own page on this site. */
export const viewerPath = (p: Pick<Paper, "class" | "subject" | "year" | "board">) => `/past-papers/${p.class}/${p.subject}/${p.year}/${p.board}`;

/** A URL that always yields a PDF: the file itself, or the server-side PDF built from the scans. */
export const downloadPath = (p: Paper) => (p.url && p.files?.length !== undefined && p.files.length > 1 ? `/api/paper-pdf/${p.class}/${p.subject}/${p.year}/${p.board}` : p.url ?? `/api/paper-pdf/${p.class}/${p.subject}/${p.year}/${p.board}`);

export function paperLabel(p: Pick<Paper, "class" | "subject" | "year" | "board">): string {
  const cls = CLASSES.find((c) => c.id === p.class)?.label ?? `${p.class}`;
  const subj = getSubject(p.class, p.subject)?.name ?? p.subject;
  const board = getBoard(p.board)?.name ?? p.board;
  return `${cls} ${subj} – ${board} ${p.year}`;
}

export function paperFileName(p: Pick<Paper, "class" | "subject" | "year" | "board">): string {
  const subj = getSubject(p.class, p.subject)?.name ?? p.subject;
  const board = getBoard(p.board)?.name ?? p.board;
  return `${p.class}th_${subj}_${board}_${p.year}.pdf`.replace(/[^\w.\-]+/g, "_");
}

export function groupSubjects<T extends { group?: string }>(subjects: T[]): { group: string; subjects: T[] }[] {
  const order: string[] = [];
  const map = new Map<string, T[]>();
  for (const s of subjects) {
    const g = s.group ?? "Other";
    if (!map.has(g)) { map.set(g, []); order.push(g); }
    map.get(g)!.push(s);
  }
  return order.map((group) => ({ group, subjects: map.get(group)! }));
}

export const SOURCE_NAMES: Record<string, string> = {
  ustad360: "ustad360.com",
  ilmkidunya: "ilmkidunya.com",
  zahidenotes: "zahidenotes.com",
  pakcity: "pakcity.org",
  local: "PakTestPro",
};
export const sourceName = (s?: string) => (s ? SOURCE_NAMES[s] ?? s : "");

/** Solved compilations that apply to one paper (same class & subject, board matches or "all", year inside range). */
export function solvedForPaper(solved: Solved[], p: Pick<Paper, "class" | "subject" | "year" | "board">): Solved[] {
  return solved.filter(
    (s) => s.class === p.class && s.subject === p.subject && (s.board === "all" || s.board === p.board) && (!s.years || (p.year >= s.years[0] && p.year <= s.years[1])),
  );
}
