// Grading. Pure functions over a built test and the student's answers, so the result screen,
// the stored attempt and any future server-side scoring all agree on the numbers.
import { questionsOf } from "./blueprint";
import type { MockQuestion, MockTest } from "./types";

/** questionId → selected option id. A question the student left blank is simply absent. */
export type AnswerMap = Record<string, string | undefined>;

export type AnswerStatus = "correct" | "incorrect" | "unattempted";

export interface GradedQuestion {
  question: MockQuestion;
  index: number;
  selected?: string;
  status: AnswerStatus;
  marks: number;
  marksObtained: number;
}

export interface Breakdown {
  key: string;
  label: string;
  total: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  marks: number;
  maxMarks: number;
  percent: number;
}

export interface ExamResult {
  totalQuestions: number;
  totalMarks: number;
  obtainedMarks: number;
  percent: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  timeConsumedSec: number;
  timeAllowedSec: number;
  grade: string;
  /** One row per subject — one row today, several once full-length papers are offered. */
  subjects: Breakdown[];
  /** Chapter-level detail inside the subject(s), so a student knows what to revise. */
  chapters: Breakdown[];
  questions: GradedQuestion[];
}

/** Punjab board grading bands. */
export function gradeOf(percent: number): string {
  if (percent >= 80) return "A+";
  if (percent >= 70) return "A";
  if (percent >= 60) return "B";
  if (percent >= 50) return "C";
  if (percent >= 40) return "D";
  if (percent >= 33) return "E";
  return "F";
}

export const PASS_PERCENT = 33;

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

function tally(rows: GradedQuestion[], key: string, label: string): Breakdown {
  const marks = rows.reduce((s, r) => s + r.marksObtained, 0);
  const maxMarks = rows.reduce((s, r) => s + r.marks, 0);
  return {
    key,
    label,
    total: rows.length,
    correct: rows.filter((r) => r.status === "correct").length,
    incorrect: rows.filter((r) => r.status === "incorrect").length,
    unattempted: rows.filter((r) => r.status === "unattempted").length,
    marks,
    maxMarks,
    percent: pct(marks, maxMarks),
  };
}

/** Grade one question. Used by gradeTest; the result screen reads the GradedQuestion rows. */
function gradeQuestion(question: MockQuestion, index: number, selected?: string): GradedQuestion {
  const status: AnswerStatus = !selected ? "unattempted" : selected === question.answer ? "correct" : "incorrect";
  return {
    question,
    index,
    selected,
    status,
    marks: question.marks,
    // No negative marking: a wrong answer scores zero, as in the board's objective paper.
    marksObtained: status === "correct" ? question.marks : 0,
  };
}

export function gradeTest(test: MockTest, answers: AnswerMap, timeConsumedSec: number): ExamResult {
  const questions = questionsOf(test).map((q, i) => gradeQuestion(q, i, answers[q.id]));
  const obtainedMarks = questions.reduce((s, r) => s + r.marksObtained, 0);
  const totalMarks = questions.reduce((s, r) => s + r.marks, 0);
  const percent = pct(obtainedMarks, totalMarks);

  const subjects = test.sections.map((s) =>
    tally(questions.filter((r) => r.question.subject === s.subject), s.subject, s.subjectName),
  );

  const chapterKeys = [...new Set(questions.map((r) => `${r.question.subject}/${r.question.chapter}`))];
  const chapters = chapterKeys
    .map((key) => {
      const rows = questions.filter((r) => `${r.question.subject}/${r.question.chapter}` === key);
      const first = rows[0].question;
      const subjectName = test.sections.find((s) => s.subject === first.subject)?.subjectName ?? first.subject;
      const label = test.sections.length > 1 ? `${subjectName} · Ch ${first.chapter}` : `Ch ${first.chapter} · ${first.chapterName}`;
      return tally(rows, key, label);
    })
    .sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));

  return {
    totalQuestions: questions.length,
    totalMarks,
    obtainedMarks,
    percent,
    correct: questions.filter((r) => r.status === "correct").length,
    incorrect: questions.filter((r) => r.status === "incorrect").length,
    unattempted: questions.filter((r) => r.status === "unattempted").length,
    timeConsumedSec: Math.max(0, Math.round(timeConsumedSec)),
    timeAllowedSec: test.durationSec,
    grade: gradeOf(percent),
    subjects,
    chapters,
    questions,
  };
}

/** Weakest chapters first — what the result screen suggests revising. */
export const weakestChapters = (result: ExamResult, limit = 3): Breakdown[] =>
  [...result.chapters].filter((c) => c.percent < 100).sort((a, b) => a.percent - b.percent).slice(0, limit);

/** Trend across a student's past attempts of the same class, newest last. */
export const averagePercent = (percents: number[]): number =>
  percents.length ? Math.round(percents.reduce((a, b) => a + b, 0) / percents.length) : 0;
