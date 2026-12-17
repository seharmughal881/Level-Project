// The Daily Question Challenge.
//
// Questions come from the past-paper question bank (lib/questions), which records real board
// questions and how often each one has appeared. Two consequences shape this whole feature:
//
//   1. Most questions in that bank are short/long answer and carry NO answer key, because the
//      bank refuses to invent one. Those cannot be auto-marked, so the student attempts them and
//      then marks themselves: "I could answer this" or "needs revision". That self-rating is
//      recorded as what it is and never presented as a score.
//   2. Only questions whose options carry a key from a cited marking scheme are auto-marked.
//
// The set is chosen deterministically from the date, class and subjects, so it does not reshuffle
// when the page is reloaded and every student in the same class sees the same question of the day.
import type { ClassId } from "@/lib/papers/taxonomy";
import type { Attempt, AttemptAnswer } from "@/lib/data/types";
import { dayOf } from "@/lib/data/metrics";
import { addDays, daysBetween, todayKey, type DayKey } from "./activity";

/** How many questions a daily challenge holds, at most. */
export const CHALLENGE_SIZE = 5;

/** `quizId` of the attempt that records one day's challenge. */
export const challengeQuizId = (date: DayKey) => `daily:${date}`;
export const challengeDateOf = (quizId: string | undefined): DayKey | null =>
  quizId && quizId.startsWith("daily:") ? quizId.slice("daily:".length) : null;

/** Recorded in `AttemptAnswer.selectedOptionId` when a question could only be self-marked. */
export const SELF_CONFIDENT = "self:confident";
export const SELF_UNSURE = "self:unsure";
export const isSelfRating = (v: string | undefined) => v === SELF_CONFIDENT || v === SELF_UNSURE;

/** The client-safe projection of a bank question that the challenge ships to the browser. */
export interface ChallengeQuestion {
  id: string;
  class: ClassId;
  subject: string;
  subjectName: string;
  type: "mcq" | "short" | "long";
  text: string;
  textUrdu?: string;
  marks?: number;
  chapterName?: string;
  /** Options without the key, in the order they are shown. */
  options?: { id: string; text: string }[];
  /** The correct option id — present only when the bank cites a marking scheme for it. */
  answerId?: string;
  answerSource?: string;
  /** Evidence from the bank: how many papers this question was recorded in, and how many checked. */
  appearanceCount: number;
  verifiedCount: number;
  /** The bank's own wording for that evidence. Never rephrase it into "important". */
  evidence: string;
  boards: string[];
  years: number[];
  /** One paper on this site where the question appeared, so the student can check it. */
  paperPath?: string;
}

export interface DailyChallenge {
  date: DayKey;
  questions: ChallengeQuestion[];
  /** Honest note when the bank could not fill the day, e.g. no questions for the chosen subjects. */
  note?: string;
  /** Subjects the questions were drawn from. */
  subjects: string[];
}

export const isAutoMarked = (q: ChallengeQuestion) => !!q.answerId && !!q.options?.length;

// ---------- deterministic selection ----------

/** FNV-1a over the parts, so the same day and profile always yield the same set. */
export function seedFrom(...parts: (string | number)[]): number {
  let h = 0x811c9dc5;
  for (const part of parts) {
    for (const ch of String(part)) {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= 0x2f;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** mulberry32 — small, fast, dependency-free. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleSeeded<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  const next = rng(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Pick up to `size` items, spread across groups so one subject cannot take the whole day.
 * Deterministic for a given seed.
 */
export function pickSpread<T>(pool: readonly T[], seed: number, size: number, groupOf: (item: T) => string): T[] {
  if (pool.length <= size) return shuffleSeeded(pool, seed);
  const groups = new Map<string, T[]>();
  for (const item of shuffleSeeded(pool, seed)) {
    const g = groupOf(item);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(item);
  }
  const order = shuffleSeeded([...groups.keys()], seed ^ 0x9e3779b9);
  const out: T[] = [];
  for (let round = 0; out.length < size; round++) {
    let tookAny = false;
    for (const g of order) {
      const bucket = groups.get(g)!;
      if (round < bucket.length) { out.push(bucket[round]); tookAny = true; }
      if (out.length >= size) break;
    }
    if (!tookAny) break;
  }
  return out;
}

/**
 * Order a pool so consecutive items come from different groups (subjects), deterministically.
 * Used instead of a plain shuffle so one subject cannot take over a day.
 */
export function interleaveByGroup<T>(pool: readonly T[], seed: number, groupOf: (item: T) => string): T[] {
  const groups = new Map<string, T[]>();
  for (const item of shuffleSeeded(pool, seed)) {
    const g = groupOf(item);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(item);
  }
  const order = shuffleSeeded([...groups.keys()], seed ^ 0x9e3779b9);
  const out: T[] = [];
  for (let round = 0; out.length < pool.length; round++) {
    let took = false;
    for (const g of order) {
      const bucket = groups.get(g)!;
      if (round < bucket.length) { out.push(bucket[round]); took = true; }
    }
    if (!took) break;
  }
  return out;
}

/** `size` items from `pool` starting at `offset`, wrapping around. */
export function windowFrom<T>(pool: readonly T[], offset: number, size: number): T[] {
  if (pool.length === 0) return [];
  const n = Math.min(size, pool.length);
  const start = ((offset % pool.length) + pool.length) % pool.length;
  return Array.from({ length: n }, (_, i) => pool[(start + i) % pool.length]);
}

/** Whole days from 1970-01-01, used to walk the pool forward one day at a time. */
export const dayIndex = (date: DayKey): number => Math.round(new Date(`${date}T00:00:00Z`).getTime() / 86400000);

// ---------- reading the recorded attempts ----------

export interface ChallengeAnswerView {
  questionId: string;
  selectedOptionId?: string;
  /** Set only where the question was auto-marked. */
  isCorrect?: boolean;
  selfRated: boolean;
  confident: boolean;
}

export const toAnswerView = (a: AttemptAnswer): ChallengeAnswerView => ({
  questionId: a.questionId,
  selectedOptionId: a.selectedOptionId,
  isCorrect: a.isCorrect,
  selfRated: isSelfRating(a.selectedOptionId),
  confident: a.selectedOptionId === SELF_CONFIDENT,
});

export interface ChallengeDay {
  date: DayKey;
  attempt: Attempt;
  finished: boolean;
  answers: ChallengeAnswerView[];
  /** Auto-marked answers only. */
  graded: number;
  correct: number;
  /** Self-marked answers only. */
  selfRated: number;
  confident: number;
}

/** Daily-challenge attempts only, newest day first. */
export function challengeDays(attempts: readonly Attempt[], answersByAttempt: Map<string, AttemptAnswer[]>): ChallengeDay[] {
  const out: ChallengeDay[] = [];
  for (const attempt of attempts) {
    const date = challengeDateOf(attempt.quizId);
    if (attempt.kind !== "quiz" || !date) continue;
    const answers = (answersByAttempt.get(attempt.id) ?? []).map(toAnswerView);
    out.push({
      date,
      attempt,
      finished: !!attempt.finishedAt,
      answers,
      graded: answers.filter((a) => typeof a.isCorrect === "boolean").length,
      correct: answers.filter((a) => a.isCorrect === true).length,
      selfRated: answers.filter((a) => a.selfRated).length,
      confident: answers.filter((a) => a.confident).length,
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export interface ChallengeSummary {
  /** Challenges the student finished. */
  played: number;
  answered: number;
  graded: number;
  correct: number;
  selfRated: number;
  confident: number;
  /** correct / graded, or null when nothing has been auto-marked yet. */
  accuracy: number | null;
  /** Finished challenges in which every auto-marked answer was right (and there was at least one). */
  perfect: number;
  /** Consecutive days ending today (or yesterday) with a finished challenge. */
  streak: number;
  playedToday: boolean;
  /** Finished days, oldest first, for the trend chart. */
  history: ChallengeDay[];
  days: DayKey[];
}

export function summariseChallenges(days: readonly ChallengeDay[], now: Date = new Date()): ChallengeSummary {
  const finished = days.filter((d) => d.finished);
  const done = new Set(finished.map((d) => d.date));
  const today = todayKey(now);
  const playedToday = done.has(today);

  let streak = 0;
  for (let d = playedToday ? today : addDays(today, -1); done.has(d); d = addDays(d, -1)) streak++;

  const graded = finished.reduce((n, d) => n + d.graded, 0);
  const correct = finished.reduce((n, d) => n + d.correct, 0);

  return {
    played: finished.length,
    answered: finished.reduce((n, d) => n + d.answers.length, 0),
    graded,
    correct,
    selfRated: finished.reduce((n, d) => n + d.selfRated, 0),
    confident: finished.reduce((n, d) => n + d.confident, 0),
    accuracy: graded > 0 ? Math.round((correct / graded) * 100) : null,
    perfect: finished.filter((d) => d.graded > 0 && d.correct === d.graded).length,
    streak,
    playedToday,
    history: [...finished].sort((a, b) => a.date.localeCompare(b.date)),
    days: [...done].sort(),
  };
}

/** Questions seen in the last `days` challenges, so a fresh day does not repeat them. */
export function recentQuestionIds(days: readonly ChallengeDay[], within = 14, now: Date = new Date()): Set<string> {
  const today = todayKey(now);
  const out = new Set<string>();
  for (const d of days) {
    if (daysBetween(d.date, today) > within) continue;
    for (const a of d.answers) out.add(a.questionId);
  }
  return out;
}

/** The local day an attempt belongs to, for the activity calendar. */
export const attemptDay = (a: Attempt): DayKey => challengeDateOf(a.quizId) ?? dayOf(a.startedAt);
