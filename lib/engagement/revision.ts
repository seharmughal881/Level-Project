// Spaced revision reminders, derived entirely from what the student has already done.
//
// A paper the student has completed comes back for revision after 3 days, then 10, then 30,
// then 90 — the usual expanding schedule. The clock re-bases on any genuine contact with the
// paper (completing it, re-opening it, or pressing "I revised this"), and the round only
// advances when the student explicitly says they revised it, so the schedule can never claim
// revision that did not happen.
import { dayOf } from "@/lib/data/metrics";
import { addDays, daysBetween, todayKey, type DayKey } from "./activity";
import type { Completion, PaperView, Revision, StudentProfile } from "@/lib/data/types";
import type { PaperRef } from "@/lib/data/metrics";

/** Days after the last contact at which each successive revision falls due. */
export const REVISION_STEPS = [3, 10, 30, 90] as const;

/** How long "remind me later" pushes a paper back. */
export const SNOOZE_DAYS = 3;

export interface DueRevision {
  paperKey: string;
  /** Which spaced step this is: 1 for the first revision after completing it. */
  round: number;
  /** The last day the student completed, opened or revised this paper. */
  lastTouched: DayKey;
  dueOn: DayKey;
  /** 0 when due today, higher the longer it has been waiting. */
  overdueDays: number;
  revisedTimes: number;
}

export interface RevisionInput {
  completions: Completion[];
  views: PaperView[];
  revisions: Revision[];
  now?: Date;
}

const intervalFor = (round: number) => REVISION_STEPS[Math.min(round, REVISION_STEPS.length - 1)];

/**
 * Papers that are due for revision today, most overdue first. Snoozed papers are left out until
 * their snooze expires, and a paper the student has already revised through every step stops
 * appearing once the last interval has run.
 */
export function dueRevisions({ completions, views, revisions, now = new Date() }: RevisionInput, limit = 50): DueRevision[] {
  const today = todayKey(now);
  const viewDay = new Map(views.map((v) => [v.paperKey, dayOf(v.lastViewedAt)]));
  const byKey = new Map(revisions.map((r) => [r.paperKey, r]));
  const out: DueRevision[] = [];

  for (const c of completions) {
    const rev = byKey.get(c.paperKey);
    if (rev?.snoozedUntil && daysBetween(today, rev.snoozedUntil) > 0) continue;

    const revisedTimes = rev?.count ?? 0;
    const touched = [dayOf(c.completedAt), rev?.revisedAt ? dayOf(rev.revisedAt) : null, viewDay.get(c.paperKey) ?? null]
      .filter((d): d is DayKey => !!d)
      .sort();
    const lastTouched = touched[touched.length - 1];
    const dueOn = addDays(lastTouched, intervalFor(revisedTimes));
    const overdueDays = daysBetween(dueOn, today);
    if (overdueDays < 0) continue;

    out.push({ paperKey: c.paperKey, round: revisedTimes + 1, lastTouched, dueOn, overdueDays, revisedTimes });
  }

  return out.sort((a, b) => b.overdueDays - a.overdueDays || a.paperKey.localeCompare(b.paperKey)).slice(0, limit);
}

export interface ColdSubject {
  subject: string;
  /** Days since the student last opened anything in this subject; null if they never have. */
  quietFor: number | null;
  /** Papers in this subject that they have not completed yet. */
  remaining: number;
}

/**
 * Chosen subjects the student has not touched for a while. Only subjects that are actually on
 * their profile appear, and a subject they have finished entirely is never nagged about.
 */
export function coldSubjects(
  profile: StudentProfile,
  scope: readonly PaperRef[],
  views: readonly PaperView[],
  completions: readonly Completion[],
  quietAfterDays = 7,
  now: Date = new Date(),
): ColdSubject[] {
  const today = todayKey(now);
  const subjectOf = new Map(scope.map((p) => [p.key, p.subject]));
  const lastSeen = new Map<string, DayKey>();
  for (const v of views) {
    const subject = subjectOf.get(v.paperKey);
    if (!subject) continue;
    const day = dayOf(v.lastViewedAt);
    if (!lastSeen.has(subject) || lastSeen.get(subject)! < day) lastSeen.set(subject, day);
  }

  const done = new Set(completions.map((c) => c.paperKey));
  const out: ColdSubject[] = [];
  for (const subject of profile.subjects) {
    const papers = scope.filter((p) => p.subject === subject);
    const remaining = papers.filter((p) => !done.has(p.key)).length;
    if (papers.length === 0 || remaining === 0) continue;
    const seen = lastSeen.get(subject);
    const quietFor = seen ? daysBetween(seen, today) : null;
    if (quietFor === null || quietFor >= quietAfterDays) out.push({ subject, quietFor, remaining });
  }
  // "never opened" sorts first; Infinity would give NaN when two subjects are both untouched.
  const quiet = (c: ColdSubject) => (c.quietFor === null ? Number.MAX_SAFE_INTEGER : c.quietFor);
  return out.sort((a, b) => quiet(b) - quiet(a) || a.subject.localeCompare(b.subject));
}
