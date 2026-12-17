// The one contract UI code talks to for student data. Implementations: LocalRepo over
// localStorage (ships now) or IndexedDB, and later an API-backed repo. Components must
// import from "@/lib/data" and never touch storage directly.
import type { ClassId } from "@/lib/papers/taxonomy";
import type { Attempt, AttemptAnswer, Award, Bookmark, Completion, Note, PaperView, QuestionBookmark, Revision, StudentDataExport, StudentProfile, StudyChapter, StudyPlan, StudySession, StudyTask, StudyTopic } from "./types";

export type Unsubscribe = () => void;
export type ProfileInput = Partial<Omit<StudentProfile, "id" | "createdAt" | "updatedAt">>;
/** A record to write: a new one without timestamps, or an existing one identified by `id`. */
export type Upsert<T> = Omit<T, "id" | "createdAt" | "updatedAt"> & { id?: string };

export interface StudentRepo {
  /** Fires after any write; used by the React hook to re-read. */
  subscribe(cb: () => void): Unsubscribe;

  profile: {
    get(): Promise<StudentProfile | null>;
    /** Creates the profile on first call, updates it afterwards. */
    save(patch: ProfileInput): Promise<StudentProfile>;
  };
  views: {
    list(): Promise<PaperView[]>;
    /** Upserts the row for this paper and bumps its counter. */
    record(paperKey: string): Promise<PaperView>;
    remove(paperKey: string): Promise<void>;
  };
  completions: {
    list(): Promise<Completion[]>;
    has(paperKey: string): Promise<boolean>;
    /** Marks done (with optional self score) or, if already done, un-marks. Resolves to the new state. */
    toggle(paperKey: string, score?: { score: number; maxScore: number }): Promise<boolean>;
    remove(paperKey: string): Promise<void>;
  };
  bookmarks: {
    list(): Promise<Bookmark[]>;
    has(paperKey: string): Promise<boolean>;
    toggle(paperKey: string): Promise<boolean>;
    remove(paperKey: string): Promise<void>;
  };
  /** Questions saved from the repeated-questions bank, keyed by question id. */
  questionBookmarks: {
    list(): Promise<QuestionBookmark[]>;
    has(questionId: string): Promise<boolean>;
    /** Saves the question, or removes it if already saved. Resolves to the new state. */
    toggle(q: { questionId: string; classId: ClassId; subject: string }): Promise<boolean>;
    remove(questionId: string): Promise<void>;
  };
  notes: {
    list(): Promise<Note[]>;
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
  awards: {
    list(): Promise<Award[]>;
    /**
     * Records badges the student has earned. Ids already awarded are skipped, so this is safe to
     * call on every page load; it resolves to the awards it actually created.
     */
    grant(badgeIds: readonly string[]): Promise<Award[]>;
  };
  revisions: {
    list(): Promise<Revision[]>;
    /** The student says they have just revised this paper; bumps its counter. */
    markRevised(paperKey: string): Promise<Revision>;
    /** Hide this paper's revision reminder until the given ISO date (YYYY-MM-DD). */
    snooze(paperKey: string, untilDate: string): Promise<Revision>;
  };
  /**
   * Study plans and everything hanging off them: chapters → topics → scheduled tasks, plus the
   * study sessions that record minutes. `remove` cascades to all four.
   */
  plans: {
    list(): Promise<StudyPlan[]>;
    save(plan: Omit<Upsert<StudyPlan>, "userId">): Promise<StudyPlan>;
    remove(id: string): Promise<void>;

    chapters(planId: string): Promise<StudyChapter[]>;
    saveChapter(chapter: Upsert<StudyChapter>): Promise<StudyChapter>;
    saveChapters(chapters: Upsert<StudyChapter>[]): Promise<StudyChapter[]>;
    /** Also removes the chapter's topics and any task pointing at them. */
    removeChapter(id: string): Promise<void>;

    topics(planId: string): Promise<StudyTopic[]>;
    saveTopic(topic: Upsert<StudyTopic>): Promise<StudyTopic>;
    saveTopics(topics: Upsert<StudyTopic>[]): Promise<StudyTopic[]>;
    /** Also removes any task pointing at the topic. */
    removeTopic(id: string): Promise<void>;

    tasks(planId: string): Promise<StudyTask[]>;
    saveTask(task: Upsert<StudyTask>): Promise<StudyTask>;
    /** One commit for a whole generated schedule. */
    saveTasks(tasks: Upsert<StudyTask>[]): Promise<StudyTask[]>;
    removeTask(id: string): Promise<void>;
    removeTasks(ids: string[]): Promise<void>;

    sessions(planId: string): Promise<StudySession[]>;
    logSession(session: Upsert<StudySession>): Promise<StudySession>;
    removeSession(id: string): Promise<void>;
  };

  exportAll(): Promise<StudentDataExport>;
  importAll(data: StudentDataExport, mode: "replace" | "merge"): Promise<void>;
  clearAll(): Promise<void>;
}
