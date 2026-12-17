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
  examDate?: string; // ISO date of the next board exam, drives the planner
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
  version: 1;
  exportedAt: string;
  profile: StudentProfile | null;
  bookmarks: Bookmark[];
  notes: Note[];
  attempts: Attempt[];
  attemptAnswers: AttemptAnswer[];
  plans: StudyPlan[];
  tasks: StudyTask[];
}
