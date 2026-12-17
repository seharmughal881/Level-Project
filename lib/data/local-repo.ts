"use client";

// Browser implementation of StudentRepo over a `Tables` backend (localStorage by default,
// IndexedDB when chosen). All record logic lives here; the backend only stores rows.
import type { StoreSpec } from "./idb";
import type { ProfileInput, StudentRepo } from "./repo";
import type { Tables } from "./storage";
import type { Attempt, AttemptAnswer, Award, BaseRecord, Bookmark, Completion, Note, PaperView, Revision, StudentDataExport, StudentProfile, StudyPlan, StudyTask } from "./types";

export const DB_NAME = "paktestpro-student";
export const DB_VERSION = 3;
export const S = {
  profile: "profile", views: "views", completions: "completions", bookmarks: "bookmarks", notes: "notes",
  attempts: "attempts", answers: "attemptAnswers", plans: "plans", tasks: "tasks",
  awards: "awards", revisions: "revisions",
} as const;
export const STORE_NAMES: readonly string[] = Object.values(S);

/** Index layout shared by the IndexedDB backend; the localStorage backend filters in memory. */
export const STORE_SPECS: StoreSpec[] = [
  { name: S.profile, keyPath: "id" },
  { name: S.views, keyPath: "id", indexes: [{ name: "paperKey", keyPath: "paperKey", unique: true }, { name: "userId", keyPath: "userId" }] },
  { name: S.completions, keyPath: "id", indexes: [{ name: "paperKey", keyPath: "paperKey", unique: true }, { name: "userId", keyPath: "userId" }] },
  { name: S.bookmarks, keyPath: "id", indexes: [{ name: "paperKey", keyPath: "paperKey", unique: true }, { name: "userId", keyPath: "userId" }] },
  { name: S.notes, keyPath: "id", indexes: [{ name: "paperKey", keyPath: "paperKey", unique: true }, { name: "userId", keyPath: "userId" }] },
  { name: S.attempts, keyPath: "id", indexes: [{ name: "paperKey", keyPath: "paperKey" }, { name: "kind", keyPath: "kind" }, { name: "userId", keyPath: "userId" }] },
  { name: S.answers, keyPath: "id", indexes: [{ name: "attemptId", keyPath: "attemptId" }] },
  { name: S.plans, keyPath: "id", indexes: [{ name: "userId", keyPath: "userId" }] },
  { name: S.tasks, keyPath: "id", indexes: [{ name: "planId", keyPath: "planId" }, { name: "date", keyPath: "date" }] },
  { name: S.awards, keyPath: "id", indexes: [{ name: "badgeId", keyPath: "badgeId", unique: true }, { name: "userId", keyPath: "userId" }] },
  { name: S.revisions, keyPath: "id", indexes: [{ name: "paperKey", keyPath: "paperKey", unique: true }, { name: "userId", keyPath: "userId" }] },
];

const EVENT = "ptp-student-change";
const now = () => new Date().toISOString();
const uuid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
const stamp = <T extends object>(r: T): T & BaseRecord => {
  const b = r as Partial<BaseRecord>;
  return { ...r, id: b.id ?? uuid(), createdAt: b.createdAt ?? now(), updatedAt: now() };
};

/**
 * Fills in anything a stored profile is missing. Fields were added to StudentProfile over time,
 * so a record saved by an older build is a valid record with holes in it, not a broken one.
 */
function withProfileDefaults<T extends StudentProfile>(p: T): T {
  const next = { ...p };
  if (!Array.isArray(next.subjects)) next.subjects = [];
  if (!(next.dailyTarget >= 1)) next.dailyTarget = 2;
  if (!(next.weeklyTarget >= 1)) next.weeklyTarget = Math.max(1, Math.round(next.dailyTarget * 5));
  if (typeof next.revisionReminders !== "boolean") next.revisionReminders = true;
  return next;
}

export class LocalRepo implements StudentRepo {
  constructor(private readonly t: Tables) {}

  private notify() { if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT)); }

  subscribe(cb: () => void) {
    if (typeof window === "undefined") return () => {};
    window.addEventListener(EVENT, cb);
    window.addEventListener("storage", cb);
    return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", cb); };
  }

  private async userId(): Promise<string> { return (await this.profile.get())?.id ?? (await this.profile.save({})).id; }

  private byKey<T extends { paperKey: string }>(store: string, paperKey: string) { return this.t.getAllBy<T>(store, "paperKey", paperKey).then((r) => r[0]); }

  profile = {
    // Normalised on the way out as well as in. A profile written before weekly goals existed
    // carries neither field, and a reader that trusted the stored shape would compute NaN from
    // an undefined target. Saving repairs the stored record; reading repairs what callers see
    // whether or not a save has happened yet.
    get: async (): Promise<StudentProfile | null> => {
      const row = (await this.t.getAll<StudentProfile>(S.profile))[0];
      return row ? withProfileDefaults(row) : null;
    },
    save: async (patch: ProfileInput): Promise<StudentProfile> => {
      const cur = await this.profile.get();
      const base: Omit<StudentProfile, keyof BaseRecord> = cur ?? { name: "", subjects: [], dailyTarget: 2, weeklyTarget: 10, revisionReminders: true };
      const next = withProfileDefaults(stamp({ ...base, ...patch }) as StudentProfile);
      await this.t.put(S.profile, next);
      this.notify();
      return next;
    },
  };

  views = {
    list: () => this.t.getAll<PaperView>(S.views),
    record: async (paperKey: string) => {
      const cur = await this.byKey<PaperView>(S.views, paperKey);
      const ts = now();
      const next = stamp(cur ? { ...cur, lastViewedAt: ts, count: cur.count + 1 } : { userId: await this.userId(), paperKey, firstViewedAt: ts, lastViewedAt: ts, count: 1 }) as PaperView;
      await this.t.put(S.views, next);
      this.notify();
      return next;
    },
    remove: async (paperKey: string) => { const cur = await this.byKey<PaperView>(S.views, paperKey); if (cur) { await this.t.delete(S.views, cur.id); this.notify(); } },
  };

  completions = {
    list: () => this.t.getAll<Completion>(S.completions),
    has: async (paperKey: string) => !!(await this.byKey<Completion>(S.completions, paperKey)),
    toggle: async (paperKey: string, score?: { score: number; maxScore: number }) => {
      const cur = await this.byKey<Completion>(S.completions, paperKey);
      if (cur) { await this.t.delete(S.completions, cur.id); this.notify(); return false; }
      await this.t.put(S.completions, stamp({ userId: await this.userId(), paperKey, completedAt: now(), ...(score ?? {}) }));
      this.notify();
      return true;
    },
    remove: async (paperKey: string) => { const cur = await this.byKey<Completion>(S.completions, paperKey); if (cur) { await this.t.delete(S.completions, cur.id); this.notify(); } },
  };

  bookmarks = {
    list: () => this.t.getAll<Bookmark>(S.bookmarks),
    has: async (paperKey: string) => !!(await this.byKey<Bookmark>(S.bookmarks, paperKey)),
    toggle: async (paperKey: string) => {
      const cur = await this.byKey<Bookmark>(S.bookmarks, paperKey);
      if (cur) { await this.t.delete(S.bookmarks, cur.id); this.notify(); return false; }
      await this.t.put(S.bookmarks, stamp({ userId: await this.userId(), paperKey }));
      this.notify();
      return true;
    },
    remove: async (paperKey: string) => { const cur = await this.byKey<Bookmark>(S.bookmarks, paperKey); if (cur) { await this.t.delete(S.bookmarks, cur.id); this.notify(); } },
  };

  notes = {
    list: () => this.t.getAll<Note>(S.notes),
    get: async (paperKey: string) => (await this.byKey<Note>(S.notes, paperKey)) ?? null,
    upsert: async (paperKey: string, body: string) => {
      const cur = await this.notes.get(paperKey);
      const next = stamp({ ...(cur ?? { userId: await this.userId(), paperKey }), body }) as Note;
      await this.t.put(S.notes, next);
      this.notify();
      return next;
    },
    remove: async (paperKey: string) => { const cur = await this.notes.get(paperKey); if (cur) { await this.t.delete(S.notes, cur.id); this.notify(); } },
  };

  attempts = {
    list: async (filter?: { kind?: Attempt["kind"]; paperKey?: string }) => {
      let rows = filter?.paperKey ? await this.t.getAllBy<Attempt>(S.attempts, "paperKey", filter.paperKey) : await this.t.getAll<Attempt>(S.attempts);
      if (filter?.kind) rows = rows.filter((a) => a.kind === filter.kind);
      return rows.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    },
    get: async (id: string) => (await this.t.get<Attempt>(S.attempts, id)) ?? null,
    start: async (input: Pick<Attempt, "kind" | "paperKey" | "quizId">) => {
      const a = stamp({ ...input, userId: await this.userId(), startedAt: now(), durationSec: 0 }) as Attempt;
      await this.t.put(S.attempts, a);
      this.notify();
      return a;
    },
    finish: async (id: string, result: Pick<Attempt, "durationSec" | "score" | "maxScore">) => {
      const cur = await this.t.get<Attempt>(S.attempts, id);
      if (!cur) throw new Error("attempt not found");
      const next = stamp({ ...cur, ...result, finishedAt: now() }) as Attempt;
      await this.t.put(S.attempts, next);
      this.notify();
      return next;
    },
    remove: async (id: string) => {
      for (const ans of await this.t.getAllBy<AttemptAnswer>(S.answers, "attemptId", id)) await this.t.delete(S.answers, ans.id);
      await this.t.delete(S.attempts, id);
      this.notify();
    },
    answers: (attemptId: string) => this.t.getAllBy<AttemptAnswer>(S.answers, "attemptId", attemptId),
    answer: async (attemptId: string, a: Pick<AttemptAnswer, "questionId" | "selectedOptionId" | "isCorrect">) => {
      const existing = (await this.t.getAllBy<AttemptAnswer>(S.answers, "attemptId", attemptId)).find((x) => x.questionId === a.questionId);
      const next = stamp({ ...(existing ?? { attemptId }), ...a }) as AttemptAnswer;
      await this.t.put(S.answers, next);
      return next;
    },
  };

  awards = {
    // Deduped on read: localStorage has no unique index, so two tabs granting the same badge in
    // the same instant can both write it. One badge is earned once however many rows exist.
    list: async () => {
      const rows = (await this.t.getAll<Award>(S.awards)).sort((a, b) => a.earnedAt.localeCompare(b.earnedAt));
      const seen = new Set<string>();
      return rows.filter((a) => {
        if (seen.has(a.badgeId)) return false;
        seen.add(a.badgeId);
        return true;
      });
    },
    grant: async (badgeIds: readonly string[]) => {
      const held = new Set((await this.t.getAll<Award>(S.awards)).map((a) => a.badgeId));
      const fresh = [...new Set(badgeIds)].filter((id) => id && !held.has(id));
      if (fresh.length === 0) return [];
      const userId = await this.userId();
      const earnedAt = now();
      const created = fresh.map((badgeId) => stamp({ userId, badgeId, earnedAt }) as Award);
      for (const a of created) await this.t.put(S.awards, a);
      this.notify();
      return created;
    },
  };

  revisions = {
    list: () => this.t.getAll<Revision>(S.revisions),
    markRevised: async (paperKey: string) => {
      const cur = await this.byKey<Revision>(S.revisions, paperKey);
      const next = stamp(
        cur
          ? { ...cur, revisedAt: now(), count: cur.count + 1, snoozedUntil: undefined }
          : { userId: await this.userId(), paperKey, revisedAt: now(), count: 1 },
      ) as Revision;
      await this.t.put(S.revisions, next);
      this.notify();
      return next;
    },
    snooze: async (paperKey: string, untilDate: string) => {
      const cur = await this.byKey<Revision>(S.revisions, paperKey);
      const next = stamp(cur ? { ...cur, snoozedUntil: untilDate } : { userId: await this.userId(), paperKey, snoozedUntil: untilDate, count: 0 }) as Revision;
      await this.t.put(S.revisions, next);
      this.notify();
      return next;
    },
  };

  plans = {
    list: () => this.t.getAll<StudyPlan>(S.plans),
    save: async (plan: Omit<StudyPlan, "id" | "createdAt" | "updatedAt" | "userId"> & { id?: string }) => {
      const cur = plan.id ? await this.t.get<StudyPlan>(S.plans, plan.id) : undefined;
      const next = stamp({ ...(cur ?? { userId: await this.userId() }), ...plan }) as StudyPlan;
      await this.t.put(S.plans, next);
      this.notify();
      return next;
    },
    remove: async (id: string) => {
      for (const t of await this.t.getAllBy<StudyTask>(S.tasks, "planId", id)) await this.t.delete(S.tasks, t.id);
      await this.t.delete(S.plans, id);
      this.notify();
    },
    tasks: async (planId: string) => (await this.t.getAllBy<StudyTask>(S.tasks, "planId", planId)).sort((a, b) => a.date.localeCompare(b.date)),
    saveTask: async (task: Omit<StudyTask, "id" | "createdAt" | "updatedAt"> & { id?: string }) => {
      const cur = task.id ? await this.t.get<StudyTask>(S.tasks, task.id) : undefined;
      const next = stamp({ ...(cur ?? {}), ...task }) as StudyTask;
      await this.t.put(S.tasks, next);
      this.notify();
      return next;
    },
    removeTask: async (id: string) => { await this.t.delete(S.tasks, id); this.notify(); },
  };

  async exportAll(): Promise<StudentDataExport> {
    return {
      version: 3,
      exportedAt: now(),
      profile: await this.profile.get(),
      views: await this.t.getAll<PaperView>(S.views),
      completions: await this.t.getAll<Completion>(S.completions),
      bookmarks: await this.t.getAll<Bookmark>(S.bookmarks),
      notes: await this.t.getAll<Note>(S.notes),
      attempts: await this.t.getAll<Attempt>(S.attempts),
      attemptAnswers: await this.t.getAll<AttemptAnswer>(S.answers),
      plans: await this.t.getAll<StudyPlan>(S.plans),
      tasks: await this.t.getAll<StudyTask>(S.tasks),
      awards: await this.t.getAll<Award>(S.awards),
      revisions: await this.t.getAll<Revision>(S.revisions),
    };
  }

  async importAll(data: StudentDataExport, mode: "replace" | "merge"): Promise<void> {
    // Version 2 backups predate badges and revision reminders; they restore with those stores empty.
    const version = (data as { version?: number } | null)?.version;
    if (!data || typeof data !== "object" || (version !== 2 && version !== 3)) throw new Error("This file is not a PakTestPro student backup.");
    const merge = async <T extends BaseRecord>(store: string, incoming: T[] | undefined): Promise<T[]> => {
      const inc = Array.isArray(incoming) ? incoming : [];
      if (mode === "replace") return inc;
      const byId = new Map((await this.t.getAll<T>(store)).map((r) => [r.id, r]));
      for (const r of inc) { const old = byId.get(r.id); if (!old || old.updatedAt < r.updatedAt) byId.set(r.id, r); }
      return [...byId.values()];
    };
    const currentProfile = await this.profile.get();
    await this.t.replaceAll({
      [S.profile]: data.profile ? [data.profile] : mode === "replace" || !currentProfile ? [] : [currentProfile],
      [S.views]: await merge(S.views, data.views),
      [S.completions]: await merge(S.completions, data.completions),
      [S.bookmarks]: await merge(S.bookmarks, data.bookmarks),
      [S.notes]: await merge(S.notes, data.notes),
      [S.attempts]: await merge(S.attempts, data.attempts),
      [S.answers]: await merge(S.answers, data.attemptAnswers),
      [S.plans]: await merge(S.plans, data.plans),
      [S.tasks]: await merge(S.tasks, data.tasks),
      [S.awards]: await merge(S.awards, data.awards),
      [S.revisions]: await merge(S.revisions, data.revisions),
    });
    this.notify();
  }

  async clearAll(): Promise<void> {
    await this.t.replaceAll(Object.fromEntries(STORE_NAMES.map((n) => [n, []])));
    this.notify();
  }
}
