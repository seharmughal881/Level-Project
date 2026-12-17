// The one contract UI code talks to for student data. Two implementations are planned:
// LocalRepo (IndexedDB, ships now) and ApiRepo (route handlers + database, later). Components
// must import from "@/lib/data" and never touch storage directly.
import type { Attempt, AttemptAnswer, Bookmark, Note, StudentDataExport, StudentProfile, StudyPlan, StudyTask } from "./types";

export type Unsubscribe = () => void;

export interface StudentRepo {
  /** Fires after any write; used by the React hook to re-read. */
  subscribe(cb: () => void): Unsubscribe;

  profile: {
    get(): Promise<StudentProfile | null>;
    /** Creates the profile on first call, updates it afterwards. */
    save(patch: Partial<Omit<StudentProfile, "id" | "createdAt" | "updatedAt">>): Promise<StudentProfile>;
  };
  bookmarks: {
    list(): Promise<Bookmark[]>;
    has(paperKey: string): Promise<boolean>;
    toggle(paperKey: string): Promise<boolean>; // resolves to the new state
    remove(paperKey: string): Promise<void>;
  };
  notes: {
    get(paperKey: string): Promise<Note | null>;
    upsert(paperKey: string, body: string): Promise<Note>;
    remove(paperKey: string): Promise<void>;
  };
  attempts: {
    list(filter?: { kind?: Attempt["kind"]; paperKey?: string }): Promise<Attempt[]>;
    get(id: string): Promise<Attempt | null>;
    start(input: Pick<Attempt, "kind" | "paperKey" | "quizId">): Promise<Attempt>;
    finish(id: string, result: Pick<Attempt, "durationSec" | "score" | "maxScore">): Promise<Attempt>;
    remove(id: string): Promise<void>;
    answers(attemptId: string): Promise<AttemptAnswer[]>;
    answer(attemptId: string, a: Pick<AttemptAnswer, "questionId" | "selectedOptionId" | "isCorrect">): Promise<AttemptAnswer>;
  };
  plans: {
    list(): Promise<StudyPlan[]>;
    save(plan: Omit<StudyPlan, "id" | "createdAt" | "updatedAt" | "userId"> & { id?: string }): Promise<StudyPlan>;
    remove(id: string): Promise<void>;
    tasks(planId: string): Promise<StudyTask[]>;
    saveTask(task: Omit<StudyTask, "id" | "createdAt" | "updatedAt"> & { id?: string }): Promise<StudyTask>;
    removeTask(id: string): Promise<void>;
  };

  exportAll(): Promise<StudentDataExport>;
  importAll(data: StudentDataExport, mode: "replace" | "merge"): Promise<void>;
  clearAll(): Promise<void>;
}
