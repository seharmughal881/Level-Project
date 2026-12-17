// Server-only bridge between the past-paper question bank (lib/questions) and the Daily Question
// Challenge. It lives apart from the rest of lib/engagement because importing lib/questions pulls
// in data/questions.json, which must never reach the browser — the same split the papers use.
//
// Nothing is invented here. A question is marked auto-markable only when the bank itself carries a
// correct option from a cited marking scheme; everything else goes out for the student to mark.
import { chaptersFor, questionsFor, subjectsWithQuestions, type Question } from "@/lib/questions";
import { evidenceLabel, appearancePath } from "@/lib/questions/model";
import { getSubject, type ClassId } from "@/lib/papers/taxonomy";
import { CHALLENGE_SIZE, dayIndex, interleaveByGroup, pickForDay, seedFrom, type ChallengeQuestion, type DailyChallenge } from "./challenge";
import type { DayKey } from "./activity";

function project(q: Question, chapterNames: Map<string, string>): ChallengeQuestion {
  const correct = q.options?.find((o) => o.isCorrect);
  return {
    id: q.id,
    class: q.class,
    subject: q.subject,
    subjectName: getSubject(q.class, q.subject)?.name ?? q.subject,
    type: q.type,
    text: q.text,
    textUrdu: q.textUrdu,
    marks: q.marks,
    chapterName: chapterNames.get(q.chapter),
    options: q.options?.map((o) => ({ id: o.id, text: o.text })),
    // Only a cited key makes it through; an option set with no correct answer stays unmarked.
    answerId: correct && q.answerSource ? correct.id : undefined,
    answerSource: correct && q.answerSource ? q.answerSource : undefined,
    appearanceCount: q.appearanceCount,
    verifiedCount: q.verifiedCount,
    evidence: evidenceLabel(q),
    boards: q.boards,
    years: q.years,
    paperPath: q.appearances[0] ? appearancePath(q.appearances[0]) : undefined,
  };
}

export interface DailyChallengeRequest {
  classId: ClassId;
  /** Subjects on the student's profile. Those without a bank are simply skipped. */
  subjects: readonly string[];
  date: DayKey;
  size?: number;
}

/**
 * The challenge for one day.
 *
 * The pool is the bank's questions for the student's class, narrowed to their subjects when any of
 * those have a bank. It is ordered once (interleaved across subjects, seeded by class and subject
 * list) and then walked forward one window per day, so a student sees new questions each day until
 * the pool has been used up rather than the same few at random.
 */
export function dailyChallenge({ classId, subjects, date, size = CHALLENGE_SIZE }: DailyChallengeRequest): DailyChallenge {
  const covered = new Set(subjectsWithQuestions(classId));
  const chosen = subjects.filter((s) => covered.has(s));
  const usingAll = chosen.length === 0;
  const pool = questionsFor(classId).filter((q) => usingAll || chosen.includes(q.subject));

  if (pool.length === 0) {
    return {
      date,
      questions: [],
      subjects: [],
      note:
        covered.size === 0
          ? "No question bank has been built for your class yet. Papers and progress still work — the daily challenge will start as soon as questions are added."
          : "There are no questions for your class yet.",
    };
  }

  const chapterNames = new Map(chaptersFor(classId).map((c) => [c.slug, c.name]));
  const ordered = interleaveByGroup(pool, seedFrom(classId, [...chosen].sort().join(",")), (q) => q.subject);
  const picked = pickForDay(ordered, dayIndex(date), size, (q) => q.id);
  const questions = picked.map((q) => project(q, chapterNames));

  const notes: string[] = [];
  if (usingAll && subjects.length > 0) {
    notes.push("None of your subjects has a question bank yet, so today's questions come from across your class.");
  }
  // Below two days' worth, some of today's questions were necessarily seen recently. Say so.
  if (pool.length < size * 2) {
    notes.push(`The bank holds ${pool.length} question${pool.length === 1 ? "" : "s"} for your subjects so far, so these will come round again.`);
  }

  return {
    date,
    questions,
    subjects: [...new Set(questions.map((q) => q.subject))],
    note: notes.join(" ") || undefined,
  };
}
