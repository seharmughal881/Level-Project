// Database-ready records for the student side. Every record has a UUID id and ISO timestamps
// so rows move to a real database unchanged. Taxonomy fields reference the slugs in
// lib/papers/taxonomy.ts; a paper is referenced by its stable key "class/subject/year/board".
import type { ClassId } from "@/lib/papers/taxonomy";

export interface BaseRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
}

/** The student using this device. One profile per browser until accounts sync through a backend. */
export interface StudentProfile extends BaseRecord {
  name: string;
  email?: string;
  classId?: ClassId;
  board?: string;
  /** Subject slugs the student is preparing (within classId). */
  subjects: string[];
  /** ISO date (YYYY-MM-DD) of the next board exam; drives the countdown. */
  examDate?: string;
  /** Papers the student aims to study per day. */
  dailyTarget: number;
  /** Papers the student aims to study per week. Defaults to five days of the daily target. */
  weeklyTarget: number;
  /** Whether spaced revision reminders are shown. Default true. */
  revisionReminders: boolean;
}

/** One row per paper the student has opened; updated on every visit. */
export interface PaperView extends BaseRecord {
  userId: string;
  paperKey: string;
  firstViewedAt: string;
  lastViewedAt: string;
  count: number;
}

/** The student marked a paper as done, optionally with a self-assessed score. */
export interface Completion extends BaseRecord {
  userId: string;
  paperKey: string;
  completedAt: string;
  score?: number;
  maxScore?: number;
}

export interface Bookmark extends BaseRecord {
  userId: string;
  paperKey: string;
}

export interface Note extends BaseRecord {
  userId: string;
  paperKey: string;
  body: string;
}

/**
 * A badge the student has earned. Only ever written once the activity that earns it has
 * actually happened (see lib/engagement/badges.ts); `earnedAt` is kept so the date never moves
 * and so a badge is never silently un-awarded when a paper is deleted from the history.
 */
export interface Award extends BaseRecord {
  userId: string;
  /** Id of a badge in the catalogue. Unknown ids are ignored, so the catalogue can change. */
  badgeId: string;
  earnedAt: string;
}

/** The student's revision of a paper they had already completed, and any snooze they set. */
export interface Revision extends BaseRecord {
  userId: string;
  paperKey: string;
  /** Last time the student said they revised it. Absent when the row only holds a snooze. */
  revisedAt?: string;
  /** ISO date (YYYY-MM-DD). The reminder for this paper stays hidden until that day. */
  snoozedUntil?: string;
  /** How many times it has been revised. */
  count: number;
}

export type AttemptKind = "paper_practice" | "quiz";

export interface Attempt extends BaseRecord {
  userId: string;
  kind: AttemptKind;
  paperKey?: string;
  quizId?: string;
  startedAt: string;
  finishedAt?: string;
  durationSec: number;
  /** Self-reported marks for paper practice; computed for quizzes. */
  score?: number;
  maxScore?: number;
}

export interface AttemptAnswer extends BaseRecord {
  attemptId: string;
  questionId: string;
  selectedOptionId?: string;
  isCorrect?: boolean;
}

export interface StudyPlan extends BaseRecord {
  userId: string;
  examDate: string;
  classId: ClassId;
  subjects: string[];
}

export interface StudyTask extends BaseRecord {
  planId: string;
  date: string; // ISO date (YYYY-MM-DD)
  paperKey?: string;
  quizId?: string;
  title: string;
  done: boolean;
}

/** Everything a device holds, for export/import and for the future one-time upload to a backend. */
export interface StudentDataExport {
  version: 3;
  exportedAt: string;
  profile: StudentProfile | null;
  views: PaperView[];
  completions: Completion[];
  bookmarks: Bookmark[];
  notes: Note[];
  attempts: Attempt[];
  attemptAnswers: AttemptAnswer[];
  plans: StudyPlan[];
  tasks: StudyTask[];
  // Optional: a backup written by a build that predates these stores restores with them empty,
  // and each agent's stores land in this export separately.
  awards?: Award[];
  revisions?: Revision[];
}
