// Progress, consistency and the reminder list. Pure functions over the plan's rows: the same
// numbers the dashboard, the Today view and the Progress view all read, computed in one place.
import type { StudyChapter, StudyPlan, StudySession, StudyTask, StudyTopic } from "@/lib/data/types";
import { addDays, diffDays, fmtDay, fmtMinutes, percent, plural, startOfWeek, todayKey } from "./dates";
import { planWindow, settingsOf, topicMinutes, type PlanWindow } from "./schedule";

export interface PlannerData {
  plan: StudyPlan;
  chapters: StudyChapter[];
  topics: StudyTopic[];
  tasks: StudyTask[];
  sessions: StudySession[];
}

/* ── tasks ─────────────────────────────────────────────────────────── */

export const isPending = (t: StudyTask) => !t.done && !t.skipped;

export function tasksFor(tasks: StudyTask[], day: string): StudyTask[] {
  return tasks
    .filter((t) => t.date === day)
    .sort((a, b) => (a.kind === b.kind ? (a.subject ?? "").localeCompare(b.subject ?? "") : a.kind === "revision" ? 1 : -1));
}

/** Pending tasks left behind on earlier days. */
export function overdueTasks(tasks: StudyTask[], today: string = todayKey()): StudyTask[] {
  return tasks.filter((t) => isPending(t) && diffDays(t.date, today) > 0).sort((a, b) => a.date.localeCompare(b.date));
}

export const dueRevisions = (tasks: StudyTask[], today: string = todayKey()) =>
  tasks.filter((t) => t.kind === "revision" && isPending(t) && diffDays(t.date, today) >= 0);

/* ── minutes studied ───────────────────────────────────────────────── */

export function minutesByDay(sessions: StudySession[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of sessions) m.set(s.date, (m.get(s.date) ?? 0) + (s.minutes || 0));
  return m;
}

export const minutesOn = (sessions: StudySession[], day: string) => minutesByDay(sessions).get(day) ?? 0;

export const totalMinutes = (sessions: StudySession[]) => sessions.reduce((n, s) => n + (s.minutes || 0), 0);

/** Consecutive days with study time, counting back from today — or yesterday, since today is not over. */
export function streak(sessions: StudySession[], today: string = todayKey()): number {
  const byDay = minutesByDay(sessions);
  let day = (byDay.get(today) ?? 0) > 0 ? today : addDays(today, -1);
  let n = 0;
  while ((byDay.get(day) ?? 0) > 0 && n < 400) { n++; day = addDays(day, -1); }
  return n;
}

export function bestStreak(sessions: StudySession[]): number {
  const days = [...minutesByDay(sessions).entries()].filter(([, m]) => m > 0).map(([d]) => d).sort();
  let best = 0, run = 0, prev: string | null = null;
  for (const d of days) {
    run = prev && diffDays(prev, d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export interface DayStat { date: string; minutes: number; target: number; met: boolean; planned: number; done: number }

/** The last `span` days, oldest first — the shape both the week strip and the bar chart read. */
export function daySeries(data: PlannerData, span = 7, end: string = todayKey()): DayStat[] {
  const target = settingsOf(data.plan).dailyMinutes;
  const byDay = minutesByDay(data.sessions);
  const out: DayStat[] = [];
  for (let i = span - 1; i >= 0; i--) {
    const date = addDays(end, -i);
    const onDay = data.tasks.filter((t) => t.date === date);
    const minutes = byDay.get(date) ?? 0;
    out.push({ date, minutes, target, met: minutes >= target, planned: onDay.length, done: onDay.filter((t) => t.done).length });
  }
  return out;
}

export interface WeekStat { start: string; end: string; minutes: number; target: number; planned: number; done: number }

export function weekSeries(data: PlannerData, weeks = 4, end: string = todayKey()): WeekStat[] {
  const target = settingsOf(data.plan).dailyMinutes * 7;
  const byDay = minutesByDay(data.sessions);
  const thisWeek = startOfWeek(end);
  const out: WeekStat[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = addDays(thisWeek, -7 * i);
    const last = addDays(start, 6);
    let minutes = 0;
    for (let d = 0; d < 7; d++) minutes += byDay.get(addDays(start, d)) ?? 0;
    const inWeek = data.tasks.filter((t) => t.date >= start && t.date <= last);
    out.push({ start, end: last, minutes, target, planned: inWeek.length, done: inWeek.filter((t) => t.done).length });
  }
  return out;
}

/** Share of the last `span` days that had any study time — the habit, not the hours. */
export function consistency(sessions: StudySession[], span = 14, today: string = todayKey()) {
  const byDay = minutesByDay(sessions);
  let studied = 0;
  for (let i = 0; i < span; i++) if ((byDay.get(addDays(today, -i)) ?? 0) > 0) studied++;
  return { studied, days: span, percent: percent(studied, span) };
}

/* ── syllabus coverage ─────────────────────────────────────────────── */

export interface SubjectProgress {
  subject: string;
  chapters: number;
  total: number;
  done: number;
  pending: number;
  percent: number;
  minutes: number;
  doneMinutes: number;
}

export function subjectProgress(data: PlannerData): SubjectProgress[] {
  const s = settingsOf(data.plan);
  return data.plan.subjects.map((subject) => {
    const topics = data.topics.filter((t) => t.subject === subject);
    const done = topics.filter((t) => t.status === "done");
    return {
      subject,
      chapters: data.chapters.filter((c) => c.subject === subject).length,
      total: topics.length,
      done: done.length,
      pending: topics.length - done.length,
      percent: percent(done.length, topics.length),
      minutes: topics.reduce((n, t) => n + topicMinutes(t, s), 0),
      doneMinutes: done.reduce((n, t) => n + topicMinutes(t, s), 0),
    };
  });
}

export interface Overview {
  window: PlanWindow | null;
  totalTopics: number;
  doneTopics: number;
  pendingTopics: number;
  percent: number;
  todayTasks: StudyTask[];
  todayDone: number;
  todayPlannedMinutes: number;
  todayMinutes: number;
  targetMinutes: number;
  targetPercent: number;
  overdue: StudyTask[];
  dueRevisions: StudyTask[];
  streak: number;
  bestStreak: number;
  consistency: { studied: number; days: number; percent: number };
  studyDaysLeft: number;
  pendingMinutes: number;
  requiredPerDay: number;
  weekMinutes: number;
  totalMinutes: number;
}

export function overview(data: PlannerData, today: string = todayKey()): Overview {
  const s = settingsOf(data.plan);
  const win = planWindow(data.plan, today);
  const todayTasks = tasksFor(data.tasks, today);
  const done = data.topics.filter((t) => t.status === "done").length;
  const pendingMinutes = data.topics.filter((t) => t.status !== "done").reduce((n, t) => n + topicMinutes(t, s), 0);
  const studyDaysLeft = win?.studyDays.length ?? 0;
  const todayMinutes = minutesOn(data.sessions, today);

  return {
    window: win,
    totalTopics: data.topics.length,
    doneTopics: done,
    pendingTopics: data.topics.length - done,
    percent: percent(done, data.topics.length),
    todayTasks,
    todayDone: todayTasks.filter((t) => t.done).length,
    todayPlannedMinutes: todayTasks.filter(isPending).reduce((n, t) => n + (t.minutes ?? 0), 0),
    todayMinutes,
    targetMinutes: s.dailyMinutes,
    targetPercent: percent(todayMinutes, s.dailyMinutes),
    overdue: overdueTasks(data.tasks, today),
    dueRevisions: dueRevisions(data.tasks, today),
    streak: streak(data.sessions, today),
    bestStreak: bestStreak(data.sessions),
    consistency: consistency(data.sessions, 14, today),
    studyDaysLeft,
    pendingMinutes,
    requiredPerDay: studyDaysLeft ? Math.ceil(pendingMinutes / studyDaysLeft) : pendingMinutes,
    weekMinutes: daySeries(data, 7, today).reduce((n, d) => n + d.minutes, 0),
    totalMinutes: totalMinutes(data.sessions),
  };
}

/* ── reminders ─────────────────────────────────────────────────────── */

export type ReminderLevel = "ok" | "info" | "warn" | "bad";
export type ReminderKind = "exam" | "syllabus" | "overdue" | "target" | "streak" | "pace" | "revision";

export interface Reminder {
  id: string;
  kind: ReminderKind;
  level: ReminderLevel;
  title: string;
  detail: string;
  /** Planner view this reminder leads to. */
  view?: "today" | "calendar" | "syllabus" | "revision" | "progress" | "settings";
}

/** What the student should notice right now, most pressing first. Text only — icons are the view's job. */
export function reminders(o: Overview): Reminder[] {
  const out: Reminder[] = [];
  const win = o.window;

  if (!win) {
    out.push({
      id: "exam-missing", kind: "exam", level: "warn",
      title: "No exam date ahead",
      detail: "Set the date of your first paper in Settings so the planner can build a schedule.",
      view: "settings",
    });
  } else if (win.daysToExam <= 7) {
    out.push({
      id: "exam-soon", kind: "exam", level: "bad",
      title: `${plural(win.daysToExam, "day")} to the exam`,
      detail: "Stay on revision and past papers now — new topics will not settle in time.",
      view: "revision",
    });
  } else if (win.daysToExam <= 30) {
    out.push({
      id: "exam-near", kind: "exam", level: "warn",
      title: `${plural(win.daysToExam, "day")} left`,
      detail: `Final revision starts ${fmtDay(win.revisionStart)}.`,
      view: "calendar",
    });
  }

  if (!o.totalTopics) {
    out.push({
      id: "syllabus-empty", kind: "syllabus", level: "info",
      title: "Add your chapters",
      detail: "The planner schedules topics, so add each subject's chapters and what you need to cover in them.",
      view: "syllabus",
    });
    return out;
  }

  if (o.overdue.length) {
    out.push({
      id: "overdue", kind: "overdue", level: "bad",
      title: `${plural(o.overdue.length, "task")} carried over`,
      detail: "Catch up today, or rebuild the plan to spread them over the days left.",
      view: "today",
    });
  }

  if (o.todayMinutes >= o.targetMinutes && o.targetMinutes > 0) {
    out.push({
      id: "target-done", kind: "target", level: "ok",
      title: "Daily target complete",
      detail: `${fmtMinutes(o.todayMinutes)} studied today. Anything more is a bonus.`,
      view: "progress",
    });
  } else if (o.todayMinutes > 0) {
    out.push({
      id: "target-part", kind: "target", level: "info",
      title: `${fmtMinutes(o.targetMinutes - o.todayMinutes)} left to hit today's target`,
      detail: `${fmtMinutes(o.todayMinutes)} of ${fmtMinutes(o.targetMinutes)} done.`,
      view: "today",
    });
  } else if (o.todayTasks.length) {
    out.push({
      id: "target-none", kind: "target", level: "warn",
      title: "Today's target not started",
      detail: `${plural(o.todayTasks.filter(isPending).length, "task")} waiting · ${fmtMinutes(o.todayPlannedMinutes)} planned.`,
      view: "today",
    });
  }

  if (o.streak >= 3) {
    out.push({ id: "streak", kind: "streak", level: "ok", title: `${plural(o.streak, "day")} study streak`, detail: "Study something today to keep it alive.", view: "progress" });
  } else if (o.streak === 0 && o.consistency.studied > 0) {
    out.push({ id: "streak-lost", kind: "streak", level: "warn", title: "Streak broken", detail: "Finish one topic today to start a new one.", view: "today" });
  }

  if (o.studyDaysLeft === 0 && o.pendingTopics > 0) {
    out.push({
      id: "pace-none", kind: "pace", level: "bad",
      title: "No study days left before revision week",
      detail: `${plural(o.pendingTopics, "topic")} still pending. Shorten the revision buffer, or drop the off days.`,
      view: "settings",
    });
  } else if (o.studyDaysLeft > 0 && o.requiredPerDay > o.targetMinutes * 1.15) {
    out.push({
      id: "pace-behind", kind: "pace", level: "bad",
      title: "Behind the required pace",
      detail: `What is left needs about ${fmtMinutes(o.requiredPerDay)} a day against your ${fmtMinutes(o.targetMinutes)} target. Raise the target or trim topics.`,
      view: "settings",
    });
  } else if (o.studyDaysLeft > 0 && o.pendingTopics > 0) {
    out.push({
      id: "pace-ok", kind: "pace", level: "ok",
      title: "On track",
      detail: `${plural(o.pendingTopics, "topic")} over ${plural(o.studyDaysLeft, "study day")} — about ${fmtMinutes(o.requiredPerDay)} a day.`,
      view: "calendar",
    });
  } else if (o.pendingTopics === 0) {
    out.push({ id: "pace-complete", kind: "pace", level: "ok", title: "Whole syllabus covered", detail: "Everything is marked done. Revision is what is left.", view: "revision" });
  }

  if (o.dueRevisions.length) {
    out.push({
      id: "revision-due", kind: "revision", level: "info",
      title: `${plural(o.dueRevisions.length, "revision")} due`,
      detail: "Spaced revision brings finished work back before you forget it.",
      view: "revision",
    });
  }

  return out;
}
