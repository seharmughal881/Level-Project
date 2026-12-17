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
  version: 2;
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
}
