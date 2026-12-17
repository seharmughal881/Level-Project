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

/**
 * A question the student saved from the repeated-questions bank. `questionId` is the id in
 * data/questions.json; `class`/`subject` are kept alongside it so the saved list can be grouped
 * and filtered without loading the whole bank.
 */
export interface QuestionBookmark extends BaseRecord {
  userId: string;
  questionId: string;
  classId: ClassId;
  subject: string;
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

/**
 * A preparation plan for one exam session. The planner keeps exactly one active plan per
 * student; the scheduling fields are optional so plans written before the planner existed
 * still load (lib/planner/schedule.ts applies PLAN_DEFAULTS to any that are absent).
 */
export interface StudyPlan extends BaseRecord {
  userId: string;
  examDate: string;
  classId: ClassId;
  subjects: string[];
  /** Minutes of study the plan aims for each day. */
  dailyMinutes?: number;
  /** Minutes given to a topic that carries no estimate of its own. */
  defaultTopicMinutes?: number;
  /** Weekdays (0 = Sunday) on which no new topics are scheduled. */
  offDays?: number[];
  /** Days immediately before the exam reserved for the final revision sweep. */
  revisionBufferDays?: number;
  /** Days after a topic is completed at which it returns for revision. */
  revisionIntervals?: number[];
}

/** A chapter of one subject inside a plan. `subject` is a slug from lib/papers/taxonomy. */
export interface StudyChapter extends BaseRecord {
  planId: string;
  subject: string;
  name: string;
  /** Chapter number as printed in the textbook; drives ordering. */
  number: number;
  order: number;
}

/**
 * The unit the planner schedules: one sitting's worth of work inside a chapter.
 * `paperKey` is set when the topic is "solve this past paper", so the task can link to the viewer.
 */
export interface StudyTopic extends BaseRecord {
  planId: string;
  chapterId: string;
  subject: string;
  title: string;
  estimatedMinutes: number;
  /** 1 easy · 2 normal · 3 hard. */
  difficulty: 1 | 2 | 3;
  status: "pending" | "done";
  completedAt?: string;
  order: number;
  paperKey?: string;
}

export type StudyTaskKind = "study" | "revision";
/** Revision pass: 1..n for spaced repetition, "final" for the pre-exam sweep. */
export type StudyRound = number | "final";

/**
 * One scheduled piece of work on one day. Rows created before the planner have only
 * title/done/paperKey; planner rows add the fields below.
 */
export interface StudyTask extends BaseRecord {
  planId: string;
  date: string; // ISO date (YYYY-MM-DD)
  paperKey?: string;
  quizId?: string;
  title: string;
  done: boolean;
  kind?: StudyTaskKind;
  /** "topic" for a single topic, "chapter" for a whole-chapter revision. */
  scope?: "topic" | "chapter";
  topicId?: string;
  chapterId?: string;
  subject?: string;
  minutes?: number;
  round?: StudyRound;
  /** Generated by the scheduler (and so safe to replace on rebuild) rather than added by hand. */
  auto?: boolean;
  /** Scheduled beyond the daily target because the syllabus does not fit the time left. */
  overflow?: boolean;
  /** Deliberately passed over; not counted as pending or done. */
  skipped?: boolean;
  completedAt?: string;
}

/** Minutes studied, the unit behind the daily target, the streak and weekly totals. */
export interface StudySession extends BaseRecord {
  planId: string;
  date: string; // ISO date (YYYY-MM-DD)
  minutes: number;
  source: "task" | "revision" | "manual";
  taskId?: string;
}

/** Everything a device holds, for export/import and for the future one-time upload to a backend. */
export interface StudentDataExport {
  /** 2 = before question bookmarks; 3 adds `questionBookmarks`; 4 adds the planner's `chapters`,
   *  `topics` and `sessions`; 5 adds `awards` and `revisions`. Every version imports. */
  version: 2 | 3 | 4 | 5;
  exportedAt: string;
  profile: StudentProfile | null;
  views: PaperView[];
  completions: Completion[];
  bookmarks: Bookmark[];
  questionBookmarks?: QuestionBookmark[];
  notes: Note[];
  attempts: Attempt[];
  attemptAnswers: AttemptAnswer[];
  plans: StudyPlan[];
  tasks: StudyTask[];
  chapters?: StudyChapter[];
  topics?: StudyTopic[];
  sessions?: StudySession[];
  // Optional: a backup written by a build that predates these stores restores with them empty,
  // and each agent's stores land in this export separately.
  awards?: Award[];
  revisions?: Revision[];
}
