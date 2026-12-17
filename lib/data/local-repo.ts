"use client";

// IndexedDB implementation of StudentRepo. One database, one object store per entity,
// indexed the way a SQL table would be. Attempts and notes can grow well past the
// localStorage quota, which is why this is not in lib/store.ts.
import { IDB, type StoreSpec } from "./idb";
import type { StudentRepo } from "./repo";
import type { Attempt, AttemptAnswer, BaseRecord, Bookmark, Note, StudentDataExport, StudentProfile, StudyPlan, StudyTask } from "./types";

const DB_NAME = "paktestpro-student";
const DB_VERSION = 1;
const S = { profile: "profile", bookmarks: "bookmarks", notes: "notes", attempts: "attempts", answers: "attemptAnswers", plans: "plans", tasks: "tasks" } as const;

const STORES: StoreSpec[] = [
  { name: S.profile, keyPath: "id" },
  { name: S.bookmarks, keyPath: "id", indexes: [{ name: "paperKey", keyPath: "paperKey", unique: true }, { name: "userId", keyPath: "userId" }] },
  { name: S.notes, keyPath: "id", indexes: [{ name: "paperKey", keyPath: "paperKey", unique: true }, { name: "userId", keyPath: "userId" }] },
  { name: S.attempts, keyPath: "id", indexes: [{ name: "paperKey", keyPath: "paperKey" }, { name: "kind", keyPath: "kind" }, { name: "userId", keyPath: "userId" }] },
  { name: S.answers, keyPath: "id", indexes: [{ name: "attemptId", keyPath: "attemptId" }] },
  { name: S.plans, keyPath: "id", indexes: [{ name: "userId", keyPath: "userId" }] },
  { name: S.tasks, keyPath: "id", indexes: [{ name: "planId", keyPath: "planId" }, { name: "date", keyPath: "date" }] },
];

const EVENT = "ptp-student-change";
const now = () => new Date().toISOString();
const uuid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
const stamp = <T extends object>(r: T): T & BaseRecord => {
  const b = r as Partial<BaseRecord>;
  return { ...r, id: b.id ?? uuid(), createdAt: b.createdAt ?? now(), updatedAt: now() };
};

export class LocalRepo implements StudentRepo {
  private db = new IDB(DB_NAME, DB_VERSION, STORES);

  private notify() { if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT)); }

  subscribe(cb: () => void) {
    window.addEventListener(EVENT, cb);
    return () => window.removeEventListener(EVENT, cb);
  }

  private async userId(): Promise<string> { return (await this.profile.get())?.id ?? (await this.profile.save({ name: "" })).id; }

  profile = {
    get: async (): Promise<StudentProfile | null> => (await this.db.getAll<StudentProfile>(S.profile))[0] ?? null,
    save: async (patch: Partial<Omit<StudentProfile, "id" | "createdAt" | "updatedAt">>): Promise<StudentProfile> => {
      const cur = await this.profile.get();
      const next = stamp({ ...(cur ?? { name: "" }), ...patch }) as StudentProfile;
      await this.db.put(S.profile, next);
      this.notify();
      return next;
    },
  };

  bookmarks = {
    list: () => this.db.getAll<Bookmark>(S.bookmarks),
    has: async (paperKey: string) => (await this.db.getAllBy<Bookmark>(S.bookmarks, "paperKey", paperKey)).length > 0,
    toggle: async (paperKey: string) => {
      const [existing] = await this.db.getAllBy<Bookmark>(S.bookmarks, "paperKey", paperKey);
      if (existing) { await this.db.delete(S.bookmarks, existing.id); this.notify(); return false; }
      await this.db.put(S.bookmarks, stamp({ userId: await this.userId(), paperKey }));
      this.notify();
      return true;
    },
    remove: async (paperKey: string) => {
      for (const b of await this.db.getAllBy<Bookmark>(S.bookmarks, "paperKey", paperKey)) await this.db.delete(S.bookmarks, b.id);
      this.notify();
    },
  };

  notes = {
    get: async (paperKey: string) => (await this.db.getAllBy<Note>(S.notes, "paperKey", paperKey))[0] ?? null,
    upsert: async (paperKey: string, body: string) => {
      const cur = await this.notes.get(paperKey);
      const next = stamp({ ...(cur ?? { userId: await this.userId(), paperKey }), body }) as Note;
      await this.db.put(S.notes, next);
      this.notify();
      return next;
    },
    remove: async (paperKey: string) => {
      const cur = await this.notes.get(paperKey);
      if (cur) { await this.db.delete(S.notes, cur.id); this.notify(); }
    },
  };

  attempts = {
    list: async (filter?: { kind?: Attempt["kind"]; paperKey?: string }) => {
      let rows = filter?.paperKey ? await this.db.getAllBy<Attempt>(S.attempts, "paperKey", filter.paperKey) : await this.db.getAll<Attempt>(S.attempts);
      if (filter?.kind) rows = rows.filter((a) => a.kind === filter.kind);
      return rows.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    },
    get: async (id: string) => (await this.db.get<Attempt>(S.attempts, id)) ?? null,
    start: async (input: Pick<Attempt, "kind" | "paperKey" | "quizId">) => {
      const a = stamp({ ...input, userId: await this.userId(), startedAt: now(), durationSec: 0 }) as Attempt;
      await this.db.put(S.attempts, a);
      this.notify();
      return a;
    },
    finish: async (id: string, result: Pick<Attempt, "durationSec" | "score" | "maxScore">) => {
      const cur = await this.db.get<Attempt>(S.attempts, id);
      if (!cur) throw new Error("attempt not found");
      const next = stamp({ ...cur, ...result, finishedAt: now() }) as Attempt;
      await this.db.put(S.attempts, next);
      this.notify();
      return next;
    },
    remove: async (id: string) => {
      for (const ans of await this.db.getAllBy<AttemptAnswer>(S.answers, "attemptId", id)) await this.db.delete(S.answers, ans.id);
      await this.db.delete(S.attempts, id);
      this.notify();
    },
    answers: (attemptId: string) => this.db.getAllBy<AttemptAnswer>(S.answers, "attemptId", attemptId),
    answer: async (attemptId: string, a: Pick<AttemptAnswer, "questionId" | "selectedOptionId" | "isCorrect">) => {
      const existing = (await this.db.getAllBy<AttemptAnswer>(S.answers, "attemptId", attemptId)).find((x) => x.questionId === a.questionId);
      const next = stamp({ ...(existing ?? { attemptId }), ...a }) as AttemptAnswer;
      await this.db.put(S.answers, next);
      return next;
    },
  };

  plans = {
    list: () => this.db.getAll<StudyPlan>(S.plans),
    save: async (plan: Omit<StudyPlan, "id" | "createdAt" | "updatedAt" | "userId"> & { id?: string }) => {
      const cur = plan.id ? await this.db.get<StudyPlan>(S.plans, plan.id) : undefined;
      const next = stamp({ ...(cur ?? { userId: await this.userId() }), ...plan }) as StudyPlan;
      await this.db.put(S.plans, next);
      this.notify();
      return next;
    },
    remove: async (id: string) => {
      for (const t of await this.db.getAllBy<StudyTask>(S.tasks, "planId", id)) await this.db.delete(S.tasks, t.id);
      await this.db.delete(S.plans, id);
      this.notify();
    },
    tasks: async (planId: string) => (await this.db.getAllBy<StudyTask>(S.tasks, "planId", planId)).sort((a, b) => a.date.localeCompare(b.date)),
    saveTask: async (task: Omit<StudyTask, "id" | "createdAt" | "updatedAt"> & { id?: string }) => {
      const cur = task.id ? await this.db.get<StudyTask>(S.tasks, task.id) : undefined;
      const next = stamp({ ...(cur ?? {}), ...task }) as StudyTask;
      await this.db.put(S.tasks, next);
      this.notify();
      return next;
    },
    removeTask: async (id: string) => { await this.db.delete(S.tasks, id); this.notify(); },
  };

  async exportAll(): Promise<StudentDataExport> {
    return {
      version: 1,
      exportedAt: now(),
      profile: await this.profile.get(),
      bookmarks: await this.db.getAll<Bookmark>(S.bookmarks),
      notes: await this.db.getAll<Note>(S.notes),
      attempts: await this.db.getAll<Attempt>(S.attempts),
      attemptAnswers: await this.db.getAll<AttemptAnswer>(S.answers),
      plans: await this.db.getAll<StudyPlan>(S.plans),
      tasks: await this.db.getAll<StudyTask>(S.tasks),
    };
  }

  async importAll(data: StudentDataExport, mode: "replace" | "merge"): Promise<void> {
    if (data.version !== 1) throw new Error(`unsupported export version ${String(data.version)}`);
    const merge = async <T extends BaseRecord>(store: string, incoming: T[]): Promise<T[]> => {
      if (mode === "replace") return incoming;
      const cur = await this.db.getAll<T>(store);
      const byId = new Map(cur.map((r) => [r.id, r]));
      for (const r of incoming) { const old = byId.get(r.id); if (!old || old.updatedAt < r.updatedAt) byId.set(r.id, r); }
      return [...byId.values()];
    };
    await this.db.replaceAll({
      [S.profile]: data.profile ? [data.profile] : mode === "replace" ? [] : [await this.profile.get()].filter(Boolean),
      [S.bookmarks]: await merge(S.bookmarks, data.bookmarks),
      [S.notes]: await merge(S.notes, data.notes),
      [S.attempts]: await merge(S.attempts, data.attempts),
      [S.answers]: await merge(S.answers, data.attemptAnswers),
      [S.plans]: await merge(S.plans, data.plans),
      [S.tasks]: await merge(S.tasks, data.tasks),
    });
    this.notify();
  }

  async clearAll(): Promise<void> {
    await this.db.replaceAll(Object.fromEntries(Object.values(S).map((n) => [n, []])));
    this.notify();
  }
}
