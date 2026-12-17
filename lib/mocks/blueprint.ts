// Turns a question bank plus a chosen exam type into an actual paper. Pure functions, no React
// and no storage, so the same code can build a paper on the server when attempts move to an API.
import { getSubject } from "@/lib/papers/taxonomy";
import { EXAM_TYPES, examMinutes, examSize, mockTestKey, type ExamConfig, type ExamSection, type ExamTypeDef, type MockQuestion, type MockTest } from "./types";

/** Deterministic PRNG (mulberry32): one seed always rebuilds the same paper, which is what makes
 *  paper assembly testable. Attempts store the built paper itself, not the seed. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

function shuffle<T>(items: T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Chapters of a subject in ascending order. */
export const chaptersOf = (questions: MockQuestion[]): { chapter: number; chapterName: string; count: number }[] => {
  const map = new Map<number, { chapter: number; chapterName: string; count: number }>();
  for (const q of questions) {
    const row = map.get(q.chapter) ?? { chapter: q.chapter, chapterName: q.chapterName, count: 0 };
    row.count++;
    map.set(q.chapter, row);
  }
  return [...map.values()].sort((a, b) => a.chapter - b.chapter);
};

/** The questions an exam type is allowed to draw from. */
export function inScope(questions: MockQuestion[], def: ExamTypeDef, chapter?: number): MockQuestion[] {
  if (def.scope === "chapter") return chapter ? questions.filter((q) => q.chapter === chapter) : [];
  if (def.scope === "full-book") return questions;
  const chapters = chaptersOf(questions).map((c) => c.chapter);
  if (chapters.length < 2) return questions;
  const half = Math.ceil(chapters.length / 2);
  const allowed = new Set(def.scope === "first-half" ? chapters.slice(0, half) : chapters.slice(half));
  return questions.filter((q) => allowed.has(q.chapter));
}

/** Is this exam type offerable for a subject whose bank holds these questions? */
export function isOffered(questions: MockQuestion[], def: ExamTypeDef, chapter?: number): boolean {
  if (def.multiSubject) return false; // decided across subjects, not inside one
  if (def.scope === "chapter") {
    // Availability is a property of the book, not of the chapter currently on screen: the
    // student may switch chapters after choosing this type. Starting is checked per chapter.
    return Math.max(0, ...chaptersOf(questions).map((c) => c.count)) >= def.minQuestions;
  }
  return inScope(questions, def, chapter).length >= def.minQuestions;
}

export interface OfferedType { def: ExamTypeDef; pool: number; available: boolean }

/**
 * Every single-subject exam type with the number of questions it can draw on and whether it can
 * be offered. One source of truth for the setup screen and for server-side callers, so the two
 * can never disagree about what a subject offers.
 */
export function offeredTypes(questions: MockQuestion[], chapter?: number): OfferedType[] {
  return EXAM_TYPES.filter((def) => !def.multiSubject).map((def) => ({
    def,
    pool: inScope(questions, def, chapter).length,
    available: isOffered(questions, def, chapter),
  }));
}

/**
 * Pick `size` questions spread as evenly as possible over the chapters in scope, so a test is
 * never three questions from one chapter and none from the rest. Within a chapter the order is
 * random, and the chosen questions are shuffled once more at the end.
 */
export function pickQuestions(pool: MockQuestion[], size: number, rand: () => number): MockQuestion[] {
  if (size >= pool.length) return shuffle(pool, rand);
  const byChapter = new Map<number, MockQuestion[]>();
  for (const q of shuffle(pool, rand)) {
    const list = byChapter.get(q.chapter) ?? [];
    list.push(q);
    byChapter.set(q.chapter, list);
  }
  const queues = shuffle([...byChapter.values()], rand);
  const picked: MockQuestion[] = [];
  while (picked.length < size) {
    let took = 0;
    for (const q of queues) {
      if (picked.length === size) break;
      const next = q.shift();
      if (next) { picked.push(next); took++; }
    }
    if (!took) break; // pool exhausted
  }
  return shuffle(picked, rand);
}

/** Options in a fresh order per attempt, so repeating a test is not a memory game of positions. */
const shuffleOptions = (q: MockQuestion, rand: () => number): MockQuestion => ({ ...q, options: shuffle(q.options, rand) });

export interface BuildInput {
  config: ExamConfig;
  /** The bank for every subject in the config, keyed by subject slug. */
  banks: Record<string, MockQuestion[]>;
  seed?: number;
  /** Keep the stored option order (used when reviewing a finished attempt). */
  keepOptionOrder?: boolean;
}

export class BlueprintError extends Error {}

/** Build the paper the student is about to sit. Throws when the bank cannot satisfy the type. */
export function buildTest({ config, banks, seed = randomSeed(), keepOptionOrder = false }: BuildInput): MockTest {
  const def = EXAM_TYPES.find((t) => t.slug === config.examType);
  if (!def) throw new BlueprintError(`Unknown examination type "${config.examType}".`);
  if (config.subjects.length === 0) throw new BlueprintError("Choose at least one subject.");
  if (!def.multiSubject && config.subjects.length > 1) throw new BlueprintError(`${def.name} covers one subject at a time.`);

  const rand = rng(seed);
  const sections: ExamSection[] = config.subjects.map((subject) => {
    const pool = inScope(banks[subject] ?? [], def, config.chapter);
    if (pool.length < def.minQuestions) {
      const name = getSubject(config.class, subject)?.name ?? subject;
      throw new BlueprintError(`${name} needs at least ${def.minQuestions} questions in this part of the book; the bank has ${pool.length}.`);
    }
    const chosen = pickQuestions(pool, examSize(def, config.class, pool.length), rand);
    return {
      subject,
      subjectName: getSubject(config.class, subject)?.name ?? subject,
      questions: keepOptionOrder ? chosen : chosen.map((q) => shuffleOptions(q, rand)),
    };
  });

  const questions = sections.flatMap((s) => s.questions);
  return {
    key: mockTestKey(config),
    title: titleFor(config, def),
    config,
    examType: def,
    sections,
    totalQuestions: questions.length,
    totalMarks: questions.reduce((sum, q) => sum + q.marks, 0),
    durationSec: examMinutes(def, config.class) * 60,
  };
}

export function titleFor(config: ExamConfig, def: ExamTypeDef): string {
  const subjects = config.subjects.map((s) => getSubject(config.class, s)?.name ?? s).join(", ");
  const chapter = config.chapter ? ` · Chapter ${config.chapter}` : "";
  return `${config.class}th ${subjects} – ${def.name}${chapter}`;
}

/** Flatten a test into the question order the runner walks through. */
export const questionsOf = (test: MockTest): MockQuestion[] => test.sections.flatMap((s) => s.questions);
