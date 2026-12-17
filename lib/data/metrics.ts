// Pure functions that turn stored activity into dashboard numbers. No storage, no React,
// so they are unit-testable and will run unchanged on a server later.
import type { ClassId } from "@/lib/papers/taxonomy";
import type { Bookmark, Completion, PaperView, StudentProfile } from "./types";

/** One row of data/search-index.json: [class, subject, year, board, kind]. */
export type IndexRow = [number, string, number, string, number];
export interface PaperRef { class: ClassId; subject: string; year: number; board: string; kind: "pdf" | "scan"; key: string }

export const keyOf = (r: IndexRow) => `${r[0]}/${r[1]}/${r[2]}/${r[3]}`;
export const toRef = (r: IndexRow): PaperRef => ({ class: r[0] as ClassId, subject: r[1], year: r[2], board: r[3], kind: r[4] === 1 ? "pdf" : "scan", key: keyOf(r) });

export function parseKey(key: string): PaperRef | null {
  const [c, subject, y, board] = key.split("/");
  const cls = Number(c), year = Number(y);
  if (![9, 10, 11, 12].includes(cls) || !subject || !Number.isInteger(year) || !board) return null;
  return { class: cls as ClassId, subject, year, board, kind: "pdf", key };
}

/** Local calendar day (YYYY-MM-DD) of an ISO timestamp. */
export const dayOf = (iso: string, at: Date = new Date(iso)) => `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
export const today = (now = new Date()) => dayOf(now.toISOString(), now);

/** Papers the student is preparing: their class, chosen subjects, their board (or every board if none chosen). */
export function scopeOf(index: IndexRow[], profile: StudentProfile): PaperRef[] {
  if (!profile.classId || profile.subjects.length === 0) return [];
  const subjects = new Set(profile.subjects);
  return index.filter((r) => r[0] === profile.classId && subjects.has(r[1]) && (!profile.board || r[3] === profile.board)).map(toRef);
}

export interface SubjectProgress { subject: string; total: number; viewed: number; completed: number; percent: number }

export function subjectProgress(scope: PaperRef[], views: PaperView[], completions: Completion[], subjects: string[]): SubjectProgress[] {
  const viewed = new Set(views.map((v) => v.paperKey));
  const done = new Set(completions.map((c) => c.paperKey));
  return subjects.map((subject) => {
    const papers = scope.filter((p) => p.subject === subject);
    const v = papers.filter((p) => viewed.has(p.key)).length;
    const c = papers.filter((p) => done.has(p.key)).length;
    return { subject, total: papers.length, viewed: v, completed: c, percent: papers.length ? Math.round((c / papers.length) * 100) : 0 };
  });
}

/** Overall preparation: completed papers inside the scope over the scope size. */
export function overallProgress(scope: PaperRef[], completions: Completion[]) {
  const done = new Set(completions.map((c) => c.paperKey));
  const completed = scope.filter((p) => done.has(p.key)).length;
  return { total: scope.length, completed, percent: scope.length ? Math.round((completed / scope.length) * 100) : 0 };
}

/** Distinct papers studied (viewed or completed) on one day. */
export function studiedOn(day: string, views: PaperView[], completions: Completion[]): Set<string> {
  const keys = new Set<string>();
  for (const v of views) if (dayOf(v.lastViewedAt) === day || dayOf(v.firstViewedAt) === day) keys.add(v.paperKey);
  for (const c of completions) if (dayOf(c.completedAt) === day) keys.add(c.paperKey);
  return keys;
}

/** Consecutive days with activity, counting back from today (or yesterday if today is still empty). */
export function streak(views: PaperView[], completions: Completion[], now = new Date()): number {
  const days = new Set<string>();
  for (const v of views) { days.add(dayOf(v.firstViewedAt)); days.add(dayOf(v.lastViewedAt)); }
  for (const c of completions) days.add(dayOf(c.completedAt));
  const d = new Date(now);
  if (!days.has(dayOf(d.toISOString(), d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayOf(d.toISOString(), d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/** Whole days until the exam; null without a date, negative once it has passed. */
export function daysUntil(isoDate: string | undefined, now = new Date()): number | null {
  if (!isoDate) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return null;
  const exam = new Date(y, m - 1, d);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((exam.getTime() - start.getTime()) / 86400000);
}

/** Viewed but not completed, most recent first. */
export function resumable(views: PaperView[], completions: Completion[], limit = 4): PaperView[] {
  const done = new Set(completions.map((c) => c.paperKey));
  return views.filter((v) => !done.has(v.paperKey)).sort((a, b) => b.lastViewedAt.localeCompare(a.lastViewedAt)).slice(0, limit);
}

/** Newest unseen paper per chosen subject, inside the scope. */
export function upNext(scope: PaperRef[], views: PaperView[], completions: Completion[], subjects: string[], perSubject = 1): PaperRef[] {
  const seen = new Set([...views.map((v) => v.paperKey), ...completions.map((c) => c.paperKey)]);
  const out: PaperRef[] = [];
  for (const subject of subjects) {
    const fresh = scope.filter((p) => p.subject === subject && !seen.has(p.key)).sort((a, b) => b.year - a.year || (a.kind === "pdf" ? -1 : 1));
    out.push(...fresh.slice(0, perSubject));
  }
  return out;
}

export const recent = (views: PaperView[], limit = 6) => [...views].sort((a, b) => b.lastViewedAt.localeCompare(a.lastViewedAt)).slice(0, limit);
export const newestFirst = <T extends { createdAt: string }>(rows: T[]) => [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
export const bookmarkKeys = (b: Bookmark[]) => new Set(b.map((x) => x.paperKey));
