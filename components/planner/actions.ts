"use client";

// Every write the planner makes, in one place. Views call these and then let the repository's
// change event re-run their query — no local mirrors of stored state.
//
// The scheduling rules themselves live in lib/planner (pure, unit-tested); this module is the
// thin layer that turns their output into repository calls.
import type { StudentRepo, StudyChapter, StudyPlan, StudySession, StudyTask, StudyTopic } from "@/lib/data";
import {
  buildSchedule, chapterRows, numberedChapters, parseChapterLines, pendingRevisionIds,
  revisionTasksFor, settingsOf, todayKey, topicRows, type PlannerData, type ScheduleStats,
} from "@/lib/planner";

export interface RebuildOptions {
  /** First day the new schedule covers. Defaults to today. */
  from?: string;
  /** Rebuild against this plan instead of the one the view was rendered with. */
  plan?: StudyPlan;
}

export interface PlannerActions {
  rebuild(opts?: RebuildOptions): Promise<ScheduleStats | null>;
  toggleTask(task: StudyTask): Promise<void>;
  toggleTopic(topic: StudyTopic): Promise<void>;
  completeChapter(chapterId: string): Promise<void>;
  logMinutes(date: string, minutes: number): Promise<void>;
  moveTask(task: StudyTask, date: string): Promise<void>;
  updateTask(task: StudyTask, patch: Partial<StudyTask>): Promise<void>;
  deleteTask(task: StudyTask): Promise<void>;
  addTask(date: string, topic: StudyTopic, kind: "study" | "revision", minutes: number): Promise<void>;
  addChaptersFromText(subject: string, text: string): Promise<number>;
  addNumberedChapters(subject: string, count: number): Promise<number>;
  renameChapter(chapter: StudyChapter, name: string, number: number): Promise<void>;
  removeChapter(chapter: StudyChapter): Promise<void>;
  addTopics(chapter: StudyChapter, titles: string[], minutes: number): Promise<number>;
  addPaperTopics(chapter: StudyChapter, papers: { paperKey: string; title: string }[], minutes: number): Promise<number>;
  updateTopic(topic: StudyTopic, patch: Partial<StudyTopic>): Promise<void>;
  removeTopic(topic: StudyTopic): Promise<void>;
  /** Returns the saved plan, so a caller can rebuild against the settings it just wrote. */
  savePlan(patch: Partial<StudyPlan>): Promise<StudyPlan>;
}

export function plannerActions(repo: StudentRepo, data: PlannerData): PlannerActions {
  const { plan, chapters, topics, tasks } = data;
  const nextOrder = (subject: string) => chapters.filter((c) => c.subject === subject).length;

  /** Log the minutes a finished task is worth. */
  const logFor = (task: StudyTask) =>
    repo.plans.logSession({
      planId: plan.id,
      date: todayKey(),
      minutes: Math.max(1, task.minutes ?? settingsOf(plan).defaultTopicMinutes),
      source: task.kind === "revision" ? "revision" : "task",
      taskId: task.id,
    });

  /**
   * Drop the sessions a task created, so undoing a tick also undoes its minutes. Read from the
   * repository rather than the render snapshot: a tick and its undo can happen before the view
   * has re-read, and the snapshot would not yet hold the session the tick wrote.
   */
  const unlogFor = async (task: StudyTask) => {
    const live: StudySession[] = await repo.plans.sessions(plan.id);
    for (const s of live.filter((x) => x.taskId === task.id)) await repo.plans.removeSession(s.id);
  };

  /** The stored row behind a snapshot the view may have taken several ticks ago. */
  const liveTopic = async (id: string) => (await repo.plans.topics(plan.id)).find((t) => t.id === id);

  const completeTopic = async (topic: StudyTopic) => {
    await repo.plans.saveTopic({ ...topic, status: "done", completedAt: new Date().toISOString() });
    const revisions = revisionTasksFor(plan, topic, todayKey());
    if (revisions.length) await repo.plans.saveTasks(revisions);
  };

  const uncompleteTopic = async (topic: StudyTopic) => {
    await repo.plans.saveTopic({ ...topic, status: "pending", completedAt: undefined });
    await repo.plans.removeTasks(pendingRevisionIds(await repo.plans.tasks(plan.id), topic.id));
  };

  /**
   * Tick or un-tick a task. Both the task and its topic are re-read first: two quick taps carry
   * the same render snapshot, and without the check the second would log the minutes again and
   * queue a second set of spaced revisions.
   */
  const toggleTask = async (task: StudyTask) => {
    const live = (await repo.plans.tasks(plan.id)).find((t) => t.id === task.id);
    if (!live) return;
    const next = !task.done;
    if (live.done === next) return;
    const topic = live.topicId ? await liveTopic(live.topicId) : undefined;
    if (!next) {
      await repo.plans.saveTask({ ...live, done: false, completedAt: undefined, skipped: false });
      await unlogFor(live);
      // Only a study pass owns the topic's status; a revision tick does not un-finish it.
      if (topic && live.kind !== "revision") await uncompleteTopic(topic);
      return;
    }
    await repo.plans.saveTask({ ...live, done: true, completedAt: new Date().toISOString(), skipped: false });
    await logFor(live);
    if (topic && live.kind !== "revision" && topic.status !== "done") await completeTopic(topic);
  };

  /** Ticking a topic in the syllabus goes through its scheduled task when it has one. */
  const toggleTopic = async (topic: StudyTopic) => {
    const task = tasks.find((t) => t.topicId === topic.id && t.kind !== "revision");
    if (task) return toggleTask(task);
    const live = await liveTopic(topic.id);
    if (!live) return;
    const next = topic.status === "done" ? "pending" : "done";
    if (live.status === next) return;
    if (next === "pending") return uncompleteTopic(live);
    await completeTopic(live);
    await repo.plans.logSession({
      planId: plan.id, date: todayKey(),
      minutes: Math.max(1, live.estimatedMinutes || settingsOf(plan).defaultTopicMinutes),
      source: "manual",
    });
  };

  return {
    async rebuild({ from = todayKey(), plan: override }: RebuildOptions = {}) {
      // `override` carries settings saved moments ago, which the render snapshot predates.
      const result = buildSchedule({ plan: override ?? plan, chapters, topics, tasks, from });
      if (!result) return null;
      await repo.plans.removeTasks(result.removeIds);
      if (result.create.length) await repo.plans.saveTasks(result.create);
      return result.stats;
    },

    toggleTask,
    toggleTopic,

    async completeChapter(chapterId) {
      for (const topic of topics.filter((t) => t.chapterId === chapterId && t.status !== "done")) {
        await toggleTopic(topic);
      }
    },

    async logMinutes(date, minutes) {
      await repo.plans.logSession({ planId: plan.id, date, minutes: Math.max(1, Math.round(minutes)), source: "manual" });
    },

    moveTask: (task, date) => repo.plans.saveTask({ ...task, date }).then(() => undefined),
    updateTask: (task, patch) => repo.plans.saveTask({ ...task, ...patch }).then(() => undefined),
    deleteTask: (task) => repo.plans.removeTask(task.id),

    async addTask(date, topic, kind, minutes) {
      await repo.plans.saveTask({
        planId: plan.id, date,
        title: kind === "revision" ? `Revise ${topic.title}` : topic.title,
        done: false, kind, scope: "topic",
        topicId: topic.id, chapterId: topic.chapterId, subject: topic.subject,
        minutes: Math.max(5, Math.round(minutes)), auto: false,
        ...(topic.paperKey ? { paperKey: topic.paperKey } : {}),
      });
    },

    async addChaptersFromText(subject, text) {
      const rows = chapterRows(plan.id, subject, parseChapterLines(text), nextOrder(subject));
      if (rows.length) await repo.plans.saveChapters(rows);
      return rows.length;
    },

    async addNumberedChapters(subject, count) {
      const rows = numberedChapters(plan.id, subject, count, nextOrder(subject));
      if (rows.length) await repo.plans.saveChapters(rows);
      return rows.length;
    },

    renameChapter: (chapter, name, number) => repo.plans.saveChapter({ ...chapter, name, number }).then(() => undefined),
    removeChapter: (chapter) => repo.plans.removeChapter(chapter.id),

    async addTopics(chapter, titles, minutes) {
      const start = topics.filter((t) => t.chapterId === chapter.id).length;
      const rows = topicRows(chapter, titles, minutes, start);
      if (rows.length) await repo.plans.saveTopics(rows);
      return rows.length;
    },

    async addPaperTopics(chapter, papers, minutes) {
      const start = topics.filter((t) => t.chapterId === chapter.id).length;
      const rows = papers.map((p, i) => ({
        planId: chapter.planId, chapterId: chapter.id, subject: chapter.subject,
        title: p.title, estimatedMinutes: Math.max(5, Math.round(minutes)),
        difficulty: 2 as const, status: "pending" as const, order: start + i, paperKey: p.paperKey,
      }));
      if (rows.length) await repo.plans.saveTopics(rows);
      return rows.length;
    },

    updateTopic: (topic, patch) => repo.plans.saveTopic({ ...topic, ...patch }).then(() => undefined),
    removeTopic: (topic) => repo.plans.removeTopic(topic.id),
    savePlan: (patch) => repo.plans.save({ ...plan, ...patch }),
  };
}
