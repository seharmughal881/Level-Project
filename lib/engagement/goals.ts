// Weekly study goals. A week runs Monday–Sunday; its progress is the number of distinct papers
// the student opened, completed or revised inside it, against the target on their profile.
//
// Past weeks are reported exactly as the records say. A week with nothing in it is shown as a
// week with nothing in it — there is no credit for weeks the student did not study.
import { addDays, dayRange, daysBetween, startOfWeek, todayKey, type DayActivity, type DayKey } from "./activity";

export interface WeekSummary {
  start: DayKey;
  end: DayKey;
  /** Distinct papers studied across the week. */
  papers: number;
  completed: number;
  revised: number;
  /** Days of the week with any activity. */
  activeDays: number;
  target: number;
  percent: number;
  met: boolean;
  /** True for the week that contains today — its numbers are still moving. */
  current: boolean;
  /** Per-day totals, Monday first, for the week strip. */
  days: { day: DayKey; papers: number; challenge: boolean; future: boolean }[];
}

function summarise(start: DayKey, activity: Map<DayKey, DayActivity>, target: number, today: DayKey): WeekSummary {
  const end = addDays(start, 6);
  const days = dayRange(start, end).map((day) => {
    const row = activity.get(day);
    return { day, papers: row?.papers ?? 0, challenge: row?.challenge ?? false, future: daysBetween(today, day) > 0 };
  });
  const papers = days.reduce((n, d) => n + d.papers, 0);
  const completed = dayRange(start, end).reduce((n, day) => n + (activity.get(day)?.completed ?? 0), 0);
  const revised = dayRange(start, end).reduce((n, day) => n + (activity.get(day)?.revised ?? 0), 0);
  return {
    start,
    end,
    papers,
    completed,
    revised,
    activeDays: days.filter((d) => d.papers > 0 || d.challenge).length,
    target,
    percent: target > 0 ? Math.min(100, Math.round((papers / target) * 100)) : 0,
    met: target > 0 && papers >= target,
    current: daysBetween(start, today) >= 0 && daysBetween(today, end) >= 0,
    days,
  };
}

/** This week's progress. */
export function currentWeek(activity: Map<DayKey, DayActivity>, target: number, now: Date = new Date()): WeekSummary {
  const today = todayKey(now);
  return summarise(startOfWeek(today), activity, target, today);
}

/** The last `weeks` weeks, newest first, including the week in progress. */
export function recentWeeks(activity: Map<DayKey, DayActivity>, target: number, weeks = 8, now: Date = new Date()): WeekSummary[] {
  const today = todayKey(now);
  const thisWeek = startOfWeek(today);
  return Array.from({ length: Math.max(1, weeks) }, (_, i) => summarise(addDays(thisWeek, -7 * i), activity, target, today));
}

/**
 * How many *finished* weeks hit the target. The week in progress is excluded: it has not been
 * earned yet, and counting it would let the number go down again on Monday.
 */
export const weeksMet = (summaries: readonly WeekSummary[]): number => summaries.filter((w) => w.met && !w.current).length;

/** Consecutive finished weeks that hit the target, counting back from the most recent one. */
export function weekGoalStreak(summaries: readonly WeekSummary[]): number {
  let n = 0;
  for (const w of summaries.filter((s) => !s.current)) {
    if (!w.met) break;
    n++;
  }
  return n;
}

/** A sensible weekly target for a student who has not chosen one: five days of their daily target. */
export const suggestedWeeklyTarget = (dailyTarget: number): number => Math.max(1, Math.round(dailyTarget * 5));
