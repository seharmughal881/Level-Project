// Client-safe types for the mock examination system. No data import here: the bank in
// data/mcqs.json is loaded only on the server through lib/mocks/index.ts, exactly as
// lib/papers/model.ts relates to lib/papers/index.ts.
//
// The question bank is deliberately generic. A question belongs to a class and a subject and
// carries its chapter, so the same records serve a single-subject test today and a full-length
// multi-subject paper later without any change to the data.
import type { ClassId } from "@/lib/papers/taxonomy";

export interface MockOption {
  /** "a" … "e", stable for one question; what an attempt stores as the selected option. */
  id: string;
  text: string;
}

export interface MockQuestion {
  /** Stable id, e.g. "9-biology-001". Attempt answers reference this, so never renumber. */
  id: string;
  class: ClassId;
  subject: string;
  chapter: number;
  chapterName: string;
  topic?: string;
  difficulty: "easy" | "medium" | "hard";
  /** Marks this question carries. 1 for every board-style MCQ today. */
  marks: number;
  stem: string;
  options: MockOption[];
  /** Option id of the correct answer. */
  answer: string;
  explanation?: string;
  /** "curated" was written for this bank; "past-paper" was transcribed from a real paper. */
  origin: "curated" | "past-paper";
  /** The archive paper a transcribed question came from ("class/subject/year/board"). */
  paperKey?: string;
}

/** What the student chose before starting: the selection steps of the exam. */
export interface ExamConfig {
  class: ClassId;
  /** Subject slugs. One today; a full-length paper will list several. */
  subjects: string[];
  /** Board slug the paper is modelled on, or "all" for a mixed paper. */
  board: string;
  examType: string;
  /** Only for chapter-wise tests. */
  chapter?: number;
}

/** One block of a test. A single-subject test has one section; a full-length paper has many. */
export interface ExamSection {
  subject: string;
  subjectName: string;
  questions: MockQuestion[];
}

/** A built, ready-to-attempt paper. Assembled in the browser from the subject's bank. */
export interface MockTest {
  /** "class/subject/board/examType" – the same shape as a paperKey, stored as the attempt's quizId. */
  key: string;
  title: string;
  config: ExamConfig;
  examType: ExamTypeDef;
  sections: ExamSection[];
  totalQuestions: number;
  totalMarks: number;
  durationSec: number;
}

export interface ExamTypeDef {
  slug: string;
  name: string;
  blurb: string;
  /** Questions per subject: a fixed count, per-class counts, or every question available. */
  size: number | "all" | Partial<Record<ClassId, number>>;
  /** Minutes allowed. Per-class where a board gives matric and inter different times. */
  minutes: number | Partial<Record<ClassId, number>>;
  /** Which part of the book the questions are drawn from. */
  scope: "full-book" | "first-half" | "second-half" | "chapter";
  /** A test of several subjects at once (full-length paper). */
  multiSubject?: boolean;
  /** Below this many questions in the bank the type is not offered. */
  minQuestions: number;
}

/**
 * The exam types a student can pick. Counts and timings follow the Punjab board objective
 * pattern: 12 MCQs in 15 minutes for matric science papers, 17 MCQs in 20 minutes for
 * intermediate ones. The rest are practice formats PakTestPro offers on top of that.
 */
export const EXAM_TYPES: ExamTypeDef[] = [
  {
    slug: "board-pattern",
    name: "Board pattern (objective)",
    blurb: "The objective section exactly as the board sets it: whole book, board timing.",
    size: { 9: 12, 10: 12, 11: 17, 12: 17 },
    minutes: { 9: 15, 10: 15, 11: 20, 12: 20 },
    scope: "full-book",
    minQuestions: 12,
  },
  {
    slug: "quick-test",
    name: "Quick test",
    blurb: "Ten MCQs from the whole book — a short revision round between study sessions.",
    size: 10,
    minutes: 10,
    scope: "full-book",
    minQuestions: 10,
  },
  {
    slug: "chapter-wise",
    name: "Chapter-wise test",
    blurb: "A short round from the one chapter you are revising today.",
    // Deliberately small: the bank holds a few MCQs per chapter, so a chapter test asks for
    // what a chapter really has. Raise this as the chapters fill up.
    size: 5,
    minutes: 6,
    scope: "chapter",
    minQuestions: 3,
  },
  {
    slug: "half-book",
    name: "Half book test (first half)",
    blurb: "Fifteen MCQs from the first half of the book, as in a mid-term test.",
    size: 15,
    minutes: 18,
    scope: "first-half",
    minQuestions: 10,
  },
  {
    slug: "half-book-2",
    name: "Half book test (second half)",
    blurb: "Fifteen MCQs from the second half of the book, for send-up preparation.",
    size: 15,
    minutes: 18,
    scope: "second-half",
    minQuestions: 10,
  },
  {
    slug: "full-book",
    name: "Full book test",
    blurb: "Twenty-five MCQs covering every chapter — the longest single-subject mock.",
    size: 25,
    minutes: 30,
    scope: "full-book",
    minQuestions: 20,
  },
  {
    slug: "full-length",
    name: "Full-length mock paper",
    blurb: "Several subjects in one sitting, like a complete board examination day.",
    size: { 9: 12, 10: 12, 11: 17, 12: 17 },
    minutes: { 9: 45, 10: 45, 11: 60, 12: 60 },
    scope: "full-book",
    multiSubject: true,
    minQuestions: 12,
  },
];

export const getExamType = (slug: string) => EXAM_TYPES.find((t) => t.slug === slug);

/** Questions this type asks per subject for a class, capped by what the bank actually holds. */
export function examSize(def: ExamTypeDef, classId: ClassId, available: number): number {
  if (def.size === "all") return available;
  const want = typeof def.size === "number" ? def.size : def.size[classId] ?? 0;
  return Math.min(want || available, available);
}

export function examMinutes(def: ExamTypeDef, classId: ClassId): number {
  return typeof def.minutes === "number" ? def.minutes : def.minutes[classId] ?? 20;
}

/** The stable identity of a test, in the same "class/subject/…" style as a paperKey. */
export const mockTestKey = (c: ExamConfig) =>
  `${c.class}/${c.subjects.join("+")}/${c.board}/${c.examType}${c.chapter ? `/ch${c.chapter}` : ""}`;

export interface ParsedTestKey {
  class: ClassId;
  subjects: string[];
  board: string;
  examType: string;
  chapter?: number;
}

export function parseTestKey(key: string): ParsedTestKey | null {
  const [c, subjects, board, examType, chapter] = key.split("/");
  const cls = Number(c);
  if (![9, 10, 11, 12].includes(cls) || !subjects || !board || !examType) return null;
  return {
    class: cls as ClassId,
    subjects: subjects.split("+"),
    board,
    examType,
    chapter: chapter?.startsWith("ch") ? Number(chapter.slice(2)) || undefined : undefined,
  };
}

export const fmtDuration = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${m}:${String(r).padStart(2, "0")}`;
};

/** Spoken form for results and history ("12 min 30 sec"). */
export const fmtDurationLong = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (!m) return `${r} sec`;
  return r ? `${m} min ${r} sec` : `${m} min`;
};
