// The scheduler. Given a plan and its syllabus it works out which topic belongs on which day,
// and which revisions follow a completed topic. Pure: it returns the rows to write and the ids
// to delete, and never touches the repository — so it is unit-testable and will run unchanged
// on a server. The caller persists the result through repo.plans.
import type { Upsert } from "@/lib/data/repo";
import type { StudyChapter, StudyPlan, StudyTask, StudyTopic } from "@/lib/data/types";
import { addDays, diffDays, dowOf, rangeDays, todayKey } from "./dates";

/** Applied to any plan field left unset, including plans written before the planner existed. */
export const PLAN_DEFAULTS = {
  dailyMinutes: 150,
  defaultTopicMinutes: 40,
  offDays: [] as number[],
  revisionBufferDays: 14,
  revisionIntervals: [1, 3, 7, 16],
} as const;

export interface PlanSettings {
  dailyMinutes: number;
  defaultTopicMinutes: number;
  offDays: number[];
  revisionBufferDays: number;
  revisionIntervals: number[];
}

export function settingsOf(plan: StudyPlan): PlanSettings {
  return {
    dailyMinutes: plan.dailyMinutes ?? PLAN_DEFAULTS.dailyMinutes,
    defaultTopicMinutes: plan.defaultTopicMinutes ?? PLAN_DEFAULTS.defaultTopicMinutes,
    offDays: plan.offDays ?? [...PLAN_DEFAULTS.offDays],
    revisionBufferDays: plan.revisionBufferDays ?? PLAN_DEFAULTS.revisionBufferDays,
    revisionIntervals: plan.revisionIntervals?.length ? plan.revisionIntervals : [...PLAN_DEFAULTS.revisionIntervals],
  };
}

export const isOffDay = (day: string, offDays: number[]) => offDays.includes(dowOf(day));
export const topicMinutes = (topic: Pick<StudyTopic, "estimatedMinutes">, s: PlanSettings) =>
  Math.max(5, Math.round(topic.estimatedMinutes || s.defaultTopicMinutes));

export interface PlanWindow {
  /** First day the schedule covers (today, or a later day when rebuilding ahead). */
  from: string;
  exam: string;
  /** First day of the final revision sweep. */
  revisionStart: string;
  /** Last day new topics may be scheduled on. */
  studyEnd: string;
  daysToExam: number;
  /** Days available for new topics: `from`…`studyEnd` minus the weekly off days. */
  studyDays: string[];
  /** `revisionStart`…`exam`, inclusive. */
  revisionDays: string[];
}

/**
 * The three fence posts of a plan: study days, the reserved revision window, and the exam.
 * Returns null without a usable exam date. When the exam is nearer than the revision buffer the
 * window collapses to revision only, which is the right advice that close to the paper.
 */
export function planWindow(plan: StudyPlan, from: string = todayKey()): PlanWindow | null {
  const exam = plan.examDate;
  if (!exam || diffDays(from, exam) < 0) return null;
  const s = settingsOf(plan);
  let revisionStart = addDays(exam, -s.revisionBufferDays);
  if (diffDays(from, revisionStart) < 0) revisionStart = from;
  const studyEnd = addDays(revisionStart, -1);
  return {
    from,
    exam,
    revisionStart,
    studyEnd,
    daysToExam: diffDays(from, exam),
    studyDays: diffDays(from, studyEnd) >= 0 ? rangeDays(from, studyEnd).filter((d) => !isOffDay(d, s.offDays)) : [],
    revisionDays: rangeDays(revisionStart, exam),
  };
}

/**
 * Spread items evenly across subjects: each subject's queue is mapped onto 0..1 and the whole
 * set sorted by that position, so a day mixes two or three subjects instead of grinding through
 * one for a week, and a subject with twice the work appears twice as often.
 */
export function interleaveBySubject<T>(items: T[], subjectOf: (x: T) => string, rank: (a: T, b: T) => number): T[] {
  const queues = new Map<string, T[]>();
  for (const item of items) {
    const key = subjectOf(item);
    const q = queues.get(key);
    if (q) q.push(item); else queues.set(key, [item]);
  }
  const spread: { item: T; at: number }[] = [];
  for (const q of queues.values()) {
    q.sort(rank);
    q.forEach((item, i) => spread.push({ item, at: (i + 0.5) / q.length }));
  }
  return spread.sort((a, b) => a.at - b.at).map((x) => x.item);
}

export interface ScheduleInput {
  plan: StudyPlan;
  chapters: StudyChapter[];
  topics: StudyTopic[];
  /** Every task of the plan; completed, skipped and past rows are preserved. */
  tasks: StudyTask[];
  from?: string;
}

/**
 * Why a rebuild could not place every pending topic.
 *  - `ok`: there was at least one study day, so nothing was left out.
 *  - `exam-inside-buffer`: the exam is nearer than the revision buffer, so the window is revision only.
 *  - `all-days-off`: there is runway, but every day in it is marked off.
 */
export type ScheduleReason = "ok" | "exam-inside-buffer" | "all-days-off";

export interface ScheduleStats {
  studyDays: number;
  revisionDays: number;
  topicsScheduled: number;
  /** Topics that did not fit the daily target; still scheduled, but flagged. */
  overflow: number;
  /** Topics with nowhere to go, because the plan has no study day at all. */
  unscheduled: number;
  /** Topics skipped because a pending task of their own is still open. */
  carried: number;
  reason: ScheduleReason;
  pendingMinutes: number;
  requiredPerDay: number;
  targetPerDay: number;
}

export interface ScheduleResult {
  /** Tasks to insert (no ids: they are new rows). */
  create: Upsert<StudyTask>[];
  /** Pending auto-generated tasks from `from` onwards, replaced by `create`. */
  removeIds: string[];
  window: PlanWindow;
  stats: ScheduleStats;
}

/**
 * Rebuild the schedule from `from` (today by default) to the exam.
 *
 * Rules, in order:
 *  1. Only *pending, generated* tasks dated on or after `from` are replaced. Completed, skipped,
 *     hand-added, pre-planner and past tasks are left exactly as they are.
 *  2. Pending topics are interleaved across subjects, then packed into study days up to the
 *     daily minute target. Revisions already queued inside the window take up their room first.
 *  3. A topic whose own task survived rule 1 — an overdue generated row, or one added by hand —
 *     is left to that task instead of being queued twice.
 *  4. Topics that still do not fit are spread over the study days and marked `overflow`, so the
 *     syllabus is never silently truncated — the UI warns about the pace instead. A plan with no
 *     study day at all is the one case where topics cannot be placed: `stats.reason` says why.
 *  5. Every chapter that has topics, and no sweep of its own already standing, gets one
 *     whole-chapter revision in the final window.
 */
export function buildSchedule({ plan, chapters, topics, tasks, from = todayKey() }: ScheduleInput): ScheduleResult | null {
  const win = planWindow(plan, from);
  if (!win) return null;
  const s = settingsOf(plan);

  // Only rows this scheduler generated (`auto === true`) are replaceable. A task added by hand,
  // or one written before the planner existed and carrying no flag, is the student's own.
  const replaceable = (t: StudyTask) => t.auto === true && !t.done && !t.skipped && diffDays(from, t.date) >= 0;
  const removeIds = tasks.filter(replaceable).map((t) => t.id);
  const kept = tasks.filter((t) => !replaceable(t));

  // Room already taken on each study day by revisions that survive the rebuild.
  const load = new Map<string, number>(win.studyDays.map((d) => [d, 0]));
  for (const t of kept) {
    if (t.done || t.skipped) continue;
    const at = load.get(t.date);
    if (at !== undefined) load.set(t.date, at + (t.minutes ?? 0));
  }

  // A surviving pending study task still owns its topic: an overdue generated row, or one the
  // student added by hand. Queueing that topic again would leave two open tasks for the same work
  // and log its minutes twice when both are ticked, so it sits this rebuild out and stays visible
  // as carried-over work.
  const spokenFor = new Set<string>();
  for (const t of kept) {
    if (t.done || t.skipped || t.kind === "revision" || !t.topicId) continue;
    spokenFor.add(t.topicId);
  }

  const chapterNumber = new Map(chapters.map((c) => [c.id, c.number || c.order || 0]));
  const pending = topics.filter((t) => t.status !== "done");
  const queue = interleaveBySubject(
    pending.filter((t) => !spokenFor.has(t.id)),
    (t) => t.subject,
    (a, b) => (chapterNumber.get(a.chapterId) ?? 0) - (chapterNumber.get(b.chapterId) ?? 0) || a.order - b.order,
  );

  const create: Upsert<StudyTask>[] = [];
  const overflow: StudyTopic[] = [];
  const days = win.studyDays;
  let cursor = 0;

  const studyTask = (topic: StudyTopic, date: string, isOverflow = false): Upsert<StudyTask> => ({
    planId: plan.id,
    date,
    title: topic.title,
    done: false,
    kind: "study",
    scope: "topic",
    topicId: topic.id,
    chapterId: topic.chapterId,
    subject: topic.subject,
    minutes: topicMinutes(topic, s),
    auto: true,
    ...(topic.paperKey ? { paperKey: topic.paperKey } : {}),
    ...(isOverflow ? { overflow: true } : {}),
  });

  for (const topic of queue) {
    const mins = topicMinutes(topic, s);
    let placed = false;
    // Walk forward from the first day with room. `load === 0` always accepts one topic, so a
    // topic longer than the whole daily target still lands somewhere.
    for (let tried = 0; cursor < days.length && tried <= days.length; tried++) {
      const day = days[cursor];
      const used = load.get(day) ?? 0;
      if (used + mins <= s.dailyMinutes || used === 0) {
        load.set(day, used + mins);
        create.push(studyTask(topic, day));
        placed = true;
        break;
      }
      cursor++;
    }
    if (!placed) overflow.push(topic);
  }

  // One study day is enough to keep every topic: the leftovers are spread across the window and
  // flagged so the UI can warn about the pace. With no study day there is nowhere to put them.
  if (days.length) {
    overflow.forEach((topic, i) => create.push(studyTask(topic, days[i % days.length], true)));
  }
  const unscheduled = days.length ? 0 : overflow.length;
  const reason: ScheduleReason = days.length
    ? "ok"
    : diffDays(from, win.studyEnd) >= 0
      ? "all-days-off"
      : "exam-inside-buffer";

  // Final sweep: one revision per chapter that has topics, spread across the revision window.
  const revisionDays = win.revisionDays.filter((d) => diffDays(from, d) >= 0);
  if (revisionDays.length) {
    // A sweep that survived rule 1 — ticked, skipped, hand-added or overdue — already covers its
    // chapter, so a rebuild must not add a second one beside it.
    const sweptAlready = new Set(
      kept
        .filter((t) => t.kind === "revision" && t.scope === "chapter" && t.round === "final" && t.chapterId)
        .map((t) => t.chapterId as string),
    );
    const withTopics = chapters.filter(
      (c) => !sweptAlready.has(c.id) && topics.some((t) => t.chapterId === c.id),
    );
    interleaveBySubject(withTopics, (c) => c.subject, (a, b) => (a.number || 0) - (b.number || 0))
      .forEach((chapter, i) => {
        create.push({
          planId: plan.id,
          date: revisionDays[i % revisionDays.length],
          title: `Revise ${chapter.name}`,
          done: false,
          kind: "revision",
          scope: "chapter",
          chapterId: chapter.id,
          subject: chapter.subject,
          minutes: 35,
          round: "final",
          auto: true,
        });
      });
  }

  const pendingMinutes = pending.reduce((n, t) => n + topicMinutes(t, s), 0);
  return {
    create,
    removeIds,
    window: win,
    stats: {
      studyDays: days.length,
      revisionDays: revisionDays.length,
      topicsScheduled: queue.length - unscheduled,
      overflow: days.length ? overflow.length : 0,
      unscheduled,
      carried: pending.length - queue.length,
      reason,
      pendingMinutes,
      requiredPerDay: days.length ? Math.ceil(pendingMinutes / days.length) : pendingMinutes,
      targetPerDay: s.dailyMinutes,
    },
  };
}

/**
 * Revisions for a topic just completed: one per interval, dropping any that would fall after the
 * exam. Spaced repetition is what keeps a chapter finished in December usable in March.
 */
export function revisionTasksFor(plan: StudyPlan, topic: StudyTopic, from: string = todayKey()): Upsert<StudyTask>[] {
  if (!plan.examDate) return [];
  const s = settingsOf(plan);
  const out: Upsert<StudyTask>[] = [];
  s.revisionIntervals.forEach((gap, i) => {
    const due = addDays(from, gap);
    if (diffDays(due, plan.examDate) < 0) return;
    out.push({
      planId: plan.id,
      date: due,
      title: `Revise ${topic.title}`,
      done: false,
      kind: "revision",
      scope: "topic",
      topicId: topic.id,
      chapterId: topic.chapterId,
      subject: topic.subject,
      minutes: Math.max(10, Math.round(topicMinutes(topic, s) * 0.4)),
      round: i + 1,
      auto: true,
      ...(topic.paperKey ? { paperKey: topic.paperKey } : {}),
    });
  });
  return out;
}

/** Spaced revisions still queued for a topic — removed when its completion is undone. */
export const pendingRevisionIds = (tasks: StudyTask[], topicId: string) =>
  tasks.filter((t) => t.topicId === topicId && t.kind === "revision" && t.round !== "final" && !t.done).map((t) => t.id);
