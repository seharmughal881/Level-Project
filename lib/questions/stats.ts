// Client-safe counters for the question bank (data/question-stats.json is a few KB, so it may
// ship to the browser; data/questions.json may not). Mirrors lib/papers/stats.ts.
import stats from "@/data/question-stats.json";
import type { BankStatus } from "./model";
import type { ClassId } from "@/lib/papers/taxonomy";

export interface QuestionCounts {
  questions: number;
  appearances: number;
  verifiedAppearances: number;
  repeated: number;
  repeatedVerified: number;
}

export interface BankMeta {
  status: BankStatus;
  curator?: string;
  sourceNote?: string;
  updatedAt?: string;
  chapters: number;
  firstYear: number | null;
  lastYear: number | null;
}

const COUNTS = stats.counts as Record<string, QuestionCounts>;
const BANKS = stats.banks as Record<string, BankMeta>;
const ZERO: QuestionCounts = { questions: 0, appearances: 0, verifiedAppearances: 0, repeated: 0, repeatedVerified: 0 };

export const questionTotals = (): QuestionCounts => ({
  questions: stats.questions,
  appearances: stats.appearances,
  verifiedAppearances: stats.verifiedAppearances,
  repeated: stats.repeated,
  repeatedVerified: stats.repeatedVerified,
});

export const questionCounts = (classId: ClassId, subject?: string): QuestionCounts =>
  COUNTS[subject ? `${classId}/${subject}` : `${classId}`] ?? ZERO;

export const bankMeta = (classId: ClassId, subject: string): BankMeta | undefined => BANKS[`${classId}/${subject}`];

export const hasBank = (classId: ClassId, subject?: string): boolean =>
  subject ? !!BANKS[`${classId}/${subject}`] : Object.keys(BANKS).some((k) => k.startsWith(`${classId}/`));

/** True while no appearance record anywhere has been checked against the original paper. */
export const nothingVerifiedYet = (): boolean => stats.verifiedAppearances === 0 && stats.appearances > 0;
