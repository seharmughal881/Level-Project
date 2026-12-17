// Calendar primitives for the engagement system: which days the student was genuinely active,
// how those days form streaks, and how they group into weeks. Pure functions over records —
// no storage, no React — so they are unit-testable and will run unchanged on a server.
//
// A "day" here is always a local calendar day (YYYY-MM-DD), matching lib/data/metrics.ts, because
// a student in Pakistan thinks in their own midnight, not UTC's.
import { dayOf } from "@/lib/data/metrics";
import type { Completion, PaperView, Revision } from "@/lib/data/types";

export type DayKey = string;

/** Monday. Pakistan's study week starts on Monday, so weekly goals run Monday–Sunday. */
export const WEEK_STARTS_ON = 1;

const parseDay = (day: DayKey): Date => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

const format = (d: Date): DayKey => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const dayKey = (d: Date): DayKey => format(d);
export const todayKey = (now: Date = new Date()): DayKey => format(now);

export function addDays(day: DayKey, n: number): DayKey {
  const d = parseDay(day);
  d.setDate(d.getDate() + n);
  return format(d);
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: DayKey, to: DayKey): number {
  return Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / 86400000);
}

/** Every day from `from` to `to` inclusive, oldest first. */
export function dayRange(from: DayKey, to: DayKey): DayKey[] {
  const out: DayKey[] = [];
  for (let d = from; daysBetween(d, to) >= 0; d = addDays(d, 1)) out.push(d);
  return out;
}

/** The Monday of the week containing `day`. */
export function startOfWeek(day: DayKey): DayKey {
  const d = parseDay(day);
  const shift = (d.getDay() - WEEK_STARTS_ON + 7) % 7;
  return addDays(day, -shift);
}

export const weekdayOf = (day: DayKey): number => parseDay(day).getDay();

/** 0–23 local hour of an ISO timestamp. */
export const hourOf = (iso: string): number => new Date(iso).getHours();

export interface DayActivity {
  day: DayKey;
  /** Distinct papers opened, completed or revised on that day. */
  papers: number;
  completed: number;
  revised: number;
  /** A daily challenge was finished on that day. */
  challenge: boolean;
  /** Everything above rolled into one count, used only to shade the calendar. */
  total: number;
}

export interface ActivityInput {
  views: PaperView[];
  completions: Completion[];
  revisions: Revision[];
  /** Finished daily-challenge attempts (see challenge.ts). */
  challengeDays?: readonly DayKey[];
}

/**
 * What the student actually did, day by day. A paper counts for a day if it was opened,
 * completed or revised on it; nothing is inferred or back-filled.
 */
export function activityByDay({ views, completions, revisions, challengeDays = [] }: ActivityInput): Map<DayKey, DayActivity> {
  const map = new Map<DayKey, DayActivity & { keys: Set<string> }>();
  const at = (day: DayKey) => {
    let row = map.get(day);
    if (!row) { row = { day, papers: 0, completed: 0, revised: 0, challenge: false, total: 0, keys: new Set() }; map.set(day, row); }
    return row;
  };
  const touch = (day: DayKey, paperKey: string) => { at(day).keys.add(paperKey); };

  for (const v of views) {
    touch(dayOf(v.firstViewedAt), v.paperKey);
    touch(dayOf(v.lastViewedAt), v.paperKey);
  }
  for (const c of completions) {
    touch(dayOf(c.completedAt), c.paperKey);
    at(dayOf(c.completedAt)).completed++;
  }
  for (const r of revisions) {
    if (!r.revisedAt) continue;
    touch(dayOf(r.revisedAt), r.paperKey);
    at(dayOf(r.revisedAt)).revised++;
  }
  for (const day of challengeDays) at(day).challenge = true;

  const out = new Map<DayKey, DayActivity>();
  for (const [day, row] of map) {
    const papers = row.keys.size;
    out.set(day, { day, papers, completed: row.completed, revised: row.revised, challenge: row.challenge, total: papers + (row.challenge ? 1 : 0) });
  }
  return out;
}

/** Days with any activity at all. */
export const activeDays = (activity: Map<DayKey, DayActivity>): Set<DayKey> =>
  new Set([...activity.values()].filter((d) => d.total > 0).map((d) => d.day));

export interface StreakState {
  /** Consecutive active days ending today, or ending yesterday when today is still empty. */
  current: number;
  /** The longest run of consecutive active days ever recorded. */
  longest: number;
  activeToday: boolean;
  /** The streak is alive but today has nothing in it yet — one quiet nudge is fair here. */
  atRisk: boolean;
  activeDays: number;
  firstDay: DayKey | null;
  lastDay: DayKey | null;
}

export function streakState(activity: Map<DayKey, DayActivity>, now: Date = new Date()): StreakState {
  const days = activeDays(activity);
  const sorted = [...days].sort();
  const today = todayKey(now);
  const activeToday = days.has(today);

  let current = 0;
  for (let d = activeToday ? today : addDays(today, -1); days.has(d); d = addDays(d, -1)) current++;

  let longest = 0;
  let run = 0;
  let prev: DayKey | null = null;
  for (const d of sorted) {
    run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1;
    if (run > longest) longest = run;
    prev = d;
  }

  return {
    current,
    longest,
    activeToday,
    atRisk: current > 0 && !activeToday,
    activeDays: days.size,
    firstDay: sorted[0] ?? null,
    lastDay: sorted[sorted.length - 1] ?? null,
  };
}

/** Distinct papers studied on one day, used by the daily target. */
export const papersOn = (activity: Map<DayKey, DayActivity>, day: DayKey): number => activity.get(day)?.papers ?? 0;

/**
 * The last `weeks` weeks as columns of seven days, Monday first, for the activity calendar.
 * Days after today are marked `future` so the current week is not drawn as if it were empty.
 */
export function calendarWeeks(
  activity: Map<DayKey, DayActivity>,
  weeks = 18,
  now: Date = new Date(),
): { day: DayKey; papers: number; challenge: boolean; future: boolean }[][] {
  const today = todayKey(now);
  const thisMonday = startOfWeek(today);
  const firstMonday = addDays(thisMonday, -7 * (Math.max(1, weeks) - 1));
  const out: { day: DayKey; papers: number; challenge: boolean; future: boolean }[][] = [];
  for (let w = 0; w < Math.max(1, weeks); w++) {
    const monday = addDays(firstMonday, 7 * w);
    out.push(
      Array.from({ length: 7 }, (_, i) => {
        const day = addDays(monday, i);
        const row = activity.get(day);
        return { day, papers: row?.papers ?? 0, challenge: row?.challenge ?? false, future: daysBetween(today, day) > 0 };
      }),
    );
  }
  return out;
}
