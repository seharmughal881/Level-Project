// One pass over the student's records that produces every number the engagement UI shows.
// Badges, milestones, goals, reminders and statistics all read from this object, so a figure
// can never disagree with itself between two cards.
//
// Everything here is derived from records the student actually created. Nothing is estimated,
// seeded or back-filled, and there is no notion of other students at all.
import { overallProgress, subjectProgress, type PaperRef, type SubjectProgress } from "@/lib/data/metrics";
import type { Attempt, AttemptAnswer, Award, Bookmark, Completion, Note, PaperView, Revision, StudentProfile } from "@/lib/data/types";
import { activityByDay, daysBetween, hourOf, papersOn, streakState, todayKey, weekdayOf, type DayActivity, type DayKey, type StreakState } from "./activity";
import { challengeDays, summariseChallenges, type ChallengeDay, type ChallengeSummary } from "./challenge";
import { allWeeks, currentWeek, recentWeeks, suggestedWeeklyTarget, weekGoalStreak, weeksMet, type WeekSummary } from "./goals";
import { coldSubjects, dueRevisions, type ColdSubject, type DueRevision } from "./revision";

export interface EngagementRecords {
  profile: StudentProfile;
  views: PaperView[];
  completions: Completion[];
  bookmarks: Bookmark[];
  notes: Note[];
  attempts: Attempt[];
  answersByAttempt: Map<string, AttemptAnswer[]>;
  revisions: Revision[];
  awards: Award[];
  /** Papers in the student's class, chosen subjects and board (lib/data/metrics.scopeOf). */
  scope: PaperRef[];
  now?: Date;
}

export interface EngagementSummary {
  now: Date;
  today: DayKey;
  profile: StudentProfile;

  /** Raw totals. */
  viewed: number;
  opens: number;
  completed: number;
  revised: number;
  revisedPapers: number;
  bookmarks: number;
  notes: number;

  /** Today against the daily target. */
  todayPapers: number;
  dailyPercent: number;

  streak: StreakState;
  week: WeekSummary;
  weeks: WeekSummary[];
  weeksMet: number;
  weekStreak: number;

  overall: { total: number; completed: number; percent: number };
  subjects: SubjectProgress[];
  subjectsStarted: number;
  subjectsFinished: number;

  challenge: ChallengeSummary;
  challengeDays: ChallengeDay[];

  due: DueRevision[];
  cold: ColdSubject[];

  activity: Map<DayKey, DayActivity>;
  /** Papers studied per weekday (0 = Sunday), across all history. */
  byWeekday: number[];
  /** Papers opened per hour of the day (0–23), from view timestamps. */
  byHour: number[];

  /** Badge ids already recorded, so the UI can tell a new award from an old one. */
  awarded: Set<string>;
  awardedAt: Map<string, string>;

  /** Papers completed per active week, used for the pace figure. */
  pacePerWeek: number | null;
  /** Whole days to the exam; null when no date is set. */
  examInDays: number | null;
  /** Papers left in scope divided by the current pace, in weeks; null when pace is unknown. */
  weeksToFinish: number | null;
}

export function buildSummary(r: EngagementRecords): EngagementSummary {
  const now = r.now ?? new Date();
  const today = todayKey(now);

  const days = challengeDays(r.attempts, r.answersByAttempt);
  const challenge = summariseChallenges(days, now);
  const activity = activityByDay({ views: r.views, completions: r.completions, revisions: r.revisions, challengeDays: challenge.days });

  const streak = streakState(activity, now);
  // The repository normalises the stored profile, but buildSummary is a pure function over
  // whatever it is handed, so it does not assume that happened: an undefined target would
  // otherwise divide into NaN and show up as a blank goal card.
  const target = r.profile.weeklyTarget >= 1 ? r.profile.weeklyTarget : suggestedWeeklyTarget(r.profile.dailyTarget >= 1 ? r.profile.dailyTarget : 2);
  const week = currentWeek(activity, target, now);
  // Twelve weeks for the chart; the whole history for the counts behind the badges.
  const weeks = recentWeeks(activity, target, 12, now);
  const everyWeek = allWeeks(activity, target, now);

  const subjects = subjectProgress(r.scope, r.views, r.completions, r.profile.subjects);
  const overall = overallProgress(r.scope, r.completions);

  const byWeekday = Array(7).fill(0) as number[];
  for (const row of activity.values()) byWeekday[weekdayOf(row.day)] += row.papers;

  const byHour = Array(24).fill(0) as number[];
  for (const v of r.views) byHour[hourOf(v.lastViewedAt)] += 1;

  // Pace: completed papers spread over the weeks the student has actually been using the site.
  const spanDays = streak.firstDay ? Math.max(1, daysBetween(streak.firstDay, today) + 1) : null;
  const pacePerWeek = spanDays && r.completions.length > 0 ? Number(((r.completions.length / spanDays) * 7).toFixed(1)) : null;
  const remaining = Math.max(0, overall.total - overall.completed);
  const examInDays = examDays(r.profile.examDate, now);

  return {
    now,
    today,
    profile: r.profile,

    viewed: r.views.length,
    opens: r.views.reduce((n, v) => n + v.count, 0),
    completed: r.completions.length,
    revised: r.revisions.reduce((n, x) => n + x.count, 0),
    revisedPapers: r.revisions.filter((x) => x.count > 0).length,
    bookmarks: r.bookmarks.length,
    notes: r.notes.length,

    todayPapers: papersOn(activity, today),
    dailyPercent: r.profile.dailyTarget > 0 ? Math.min(100, Math.round((papersOn(activity, today) / r.profile.dailyTarget) * 100)) : 0,

    streak,
    week,
    weeks,
    weeksMet: weeksMet(everyWeek),
    weekStreak: weekGoalStreak(everyWeek),

    overall,
    subjects,
    subjectsStarted: subjects.filter((s) => s.viewed > 0 || s.completed > 0).length,
    subjectsFinished: subjects.filter((s) => s.total > 0 && s.completed === s.total).length,

    challenge,
    challengeDays: days,

    due: dueRevisions({ completions: r.completions, views: r.views, revisions: r.revisions, now }),
    cold: coldSubjects(r.profile, r.scope, r.views, r.completions, 7, now),

    activity,
    byWeekday,
    byHour,

    awarded: new Set(r.awards.map((a) => a.badgeId)),
    awardedAt: new Map(r.awards.map((a) => [a.badgeId, a.earnedAt])),

    pacePerWeek,
    examInDays,
    weeksToFinish: pacePerWeek && pacePerWeek > 0 && remaining > 0 ? Math.ceil(remaining / pacePerWeek) : null,
  };
}

function examDays(isoDate: string | undefined, now: Date): number | null {
  if (!isoDate) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return null;
  return Math.round((new Date(y, m - 1, d).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
}
