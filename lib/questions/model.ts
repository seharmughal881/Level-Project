// Client-safe types and helpers for the question bank. No data import here: data/questions.json
// is loaded only on the server through lib/questions/index.ts, exactly like the paper manifest.
//
// The one rule this file exists to enforce: a question's frequency is never a stored opinion.
// It is `appearances.length` — one record per (board, year) paper the question was read in, each
// pointing at a paper that exists in data/papers.json. Nothing in the UI may describe a question
// or a topic as repeated or important except through `evidenceTier` / `topicTier` below.
import { CLASSES, getBoard, getSubject, type ClassId } from "@/lib/papers/taxonomy";

export type QuestionType = "mcq" | "short" | "long";

/**
 * How far a bank has been checked.
 * - `sample`   – curated to exercise the feature; records are NOT checked against the papers.
 * - `curated`  – every record was read off the paper it cites.
 */
export type BankStatus = "sample" | "curated";

export interface Topic {
  slug: string;
  name: string;
}

export interface Chapter {
  slug: string;
  /** Chapter number as printed in the Punjab textbook, when known. */
  number?: number;
  name: string;
  topics: Topic[];
}

/** One sighting of a question in one paper. This is the only thing frequency is counted from. */
export interface Appearance {
  board: string;
  year: number;
  /** "class/subject/year/board" — validated against data/papers.json at build time. */
  paperKey: string;
  /** Question number as printed on the paper, e.g. "2(iii)" or "Q.5(b)". */
  questionNo?: string;
  marks?: number;
  /** Where the record was read: a source slug from lib/papers/model.ts, or a curator's name. */
  source?: string;
  /**
   * ISO date (YYYY-MM-DD) on which a human compared this record against the paper itself.
   * Absent means "recorded but not yet checked" — such records are shown, counted separately,
   * and never allowed to support a claim that a question or topic is important.
   */
  verifiedAt?: string;
  note?: string;
}

export interface QuestionOption {
  id: string;
  text: string;
  /** Only ever set from a published marking scheme or solved paper cited in `answerSource`. */
  isCorrect?: boolean;
}

export interface Question {
  id: string;
  class: ClassId;
  subject: string;
  type: QuestionType;
  text: string;
  /** Urdu-medium wording when the paper prints both. */
  textUrdu?: string;
  marks?: number;
  chapter: string;
  topics: string[];
  options?: QuestionOption[];
  /** Where an answer key came from, if options carry `isCorrect`. */
  answerSource?: string;
  /** Lexical fingerprint of `text` (lib/questions/normalize.mjs). Equal fingerprint = one question. */
  fingerprint: string;
  /** Every paper this question was recorded in, newest first. Generated, never hand-written. */
  appearances: Appearance[];
  /** appearances.length. */
  appearanceCount: number;
  /** Appearances carrying a `verifiedAt` date. */
  verifiedCount: number;
  /** Distinct boards / years across `appearances`, sorted. */
  boards: string[];
  years: number[];
  status: BankStatus;
}

export interface QuestionBank {
  class: ClassId;
  subject: string;
  status: BankStatus;
  /** Who curated it and from what, shown to students as provenance. */
  curator?: string;
  sourceNote?: string;
  updatedAt?: string;
  chapters: Chapter[];
  questions: Question[];
}

/**
 * How much historical evidence stands behind a question.
 * - `none`     – one record or none: say nothing about repetition.
 * - `recorded` – 2+ records, but fewer than 2 of them checked against the paper. Report the
 *                count as a property of the dataset and label it unverified.
 * - `verified` – 2+ records checked against the papers. Only this tier may be called repeated.
 */
export type EvidenceTier = "none" | "recorded" | "verified";

export function evidenceTier(q: Pick<Question, "appearanceCount" | "verifiedCount">): EvidenceTier {
  if (q.verifiedCount >= 2 && q.verifiedCount === q.appearanceCount) return "verified";
  if (q.appearanceCount >= 2) return "recorded";
  return "none";
}

/** Wording for a question's evidence that is true at every tier. Never says "important". */
export function evidenceLabel(q: Pick<Question, "appearanceCount" | "verifiedCount">): string {
  const n = q.appearanceCount;
  const papers = `${n} paper${n === 1 ? "" : "s"}`;
  switch (evidenceTier(q)) {
    case "verified":
      return `Repeated: found in ${papers}, all checked against the originals`;
    case "recorded":
      return q.verifiedCount > 0
        ? `${papers} recorded · ${q.verifiedCount} checked against the originals so far`
        : `${papers} recorded · not yet checked against the originals`;
    default:
      return n === 1 ? "1 paper recorded" : "No appearance recorded yet";
  }
}

export const questionKey = (q: Pick<Question, "class" | "subject" | "id">) => `${q.class}/${q.subject}/${q.id}`;

export function questionLabel(q: Pick<Question, "class" | "subject">): string {
  const cls = CLASSES.find((c) => c.id === q.class)?.label ?? `${q.class}`;
  const subj = getSubject(q.class, q.subject)?.name ?? q.subject;
  return `${cls} ${subj}`;
}

export function appearanceLabel(a: Appearance): string {
  return `${getBoard(a.board)?.name ?? a.board} ${a.year}${a.questionNo ? ` · Q${a.questionNo}` : ""}`;
}

/** The paper page an appearance cites, so every count can be checked by the student. */
export const appearancePath = (a: Appearance) => `/past-papers/${a.paperKey}`;

export const TYPE_LABELS: Record<QuestionType, string> = {
  mcq: "MCQ",
  short: "Short question",
  long: "Long question",
};

export interface QuestionFilter {
  classId?: ClassId;
  subject?: string;
  board?: string;
  chapter?: string;
  topic?: string;
  type?: QuestionType;
  /** Keep only questions recorded in at least this many papers. */
  minAppearances?: number;
  /** Free text matched against the normalised question text. */
  text?: string;
}

/** Apply a filter to a list of questions. A board filter keeps a question if any appearance is from that board. */
export function filterQuestions(questions: Question[], f: QuestionFilter): Question[] {
  const needle = f.text?.trim().toLowerCase();
  return questions.filter((q) => {
    if (f.classId && q.class !== f.classId) return false;
    if (f.subject && q.subject !== f.subject) return false;
    if (f.type && q.type !== f.type) return false;
    if (f.chapter && q.chapter !== f.chapter) return false;
    if (f.topic && !q.topics.includes(f.topic)) return false;
    if (f.board && !q.boards.includes(f.board)) return false;
    if (f.minAppearances && q.appearanceCount < f.minAppearances) return false;
    if (needle && !q.text.toLowerCase().includes(needle) && !(q.textUrdu ?? "").includes(needle)) return false;
    return true;
  });
}

/** Most-recorded first, then by how widely it spread across boards, then newest. */
export function byFrequency(a: Question, b: Question): number {
  return (
    b.appearanceCount - a.appearanceCount ||
    b.verifiedCount - a.verifiedCount ||
    b.boards.length - a.boards.length ||
    (b.years[0] ?? 0) - (a.years[0] ?? 0) ||
    a.text.localeCompare(b.text)
  );
}

export interface TopicFrequency {
  chapter: string;
  chapterName: string;
  topic: string;
  topicName: string;
  /** Questions in the dataset carrying this topic. */
  questions: number;
  /** Appearance records across those questions — the number the ranking uses. */
  appearances: number;
  verifiedAppearances: number;
  years: number[];
  boards: string[];
}

/**
 * Count appearance records per topic. Pure counting over the dataset given: it adds nothing,
 * weights nothing and predicts nothing.
 */
export function topicFrequency(questions: Question[], chapters: Chapter[]): TopicFrequency[] {
  const chapterName = new Map(chapters.map((c) => [c.slug, c.number ? `${c.number}. ${c.name}` : c.name]));
  const topicName = new Map(chapters.flatMap((c) => c.topics.map((t) => [t.slug, t.name] as const)));
  const rows = new Map<string, TopicFrequency>();

  for (const q of questions) {
    for (const topic of q.topics) {
      const key = `${q.chapter}/${topic}`;
      let row = rows.get(key);
      if (!row) {
        row = {
          chapter: q.chapter,
          chapterName: chapterName.get(q.chapter) ?? q.chapter,
          topic,
          topicName: topicName.get(topic) ?? topic,
          questions: 0,
          appearances: 0,
          verifiedAppearances: 0,
          years: [],
          boards: [],
        };
        rows.set(key, row);
      }
      row.questions += 1;
      row.appearances += q.appearanceCount;
      row.verifiedAppearances += q.verifiedCount;
      for (const y of q.years) if (!row.years.includes(y)) row.years.push(y);
      for (const b of q.boards) if (!row.boards.includes(b)) row.boards.push(b);
    }
  }

  for (const row of rows.values()) {
    row.years.sort((a, b) => b - a);
    row.boards.sort();
  }
  return [...rows.values()].sort(
    (a, b) => b.appearances - a.appearances || b.questions - a.questions || a.topicName.localeCompare(b.topicName),
  );
}

/**
 * A topic may only be called important when EVERY record behind it was checked and it recurs
 * across more than one year — otherwise it is just "what this dataset happens to contain".
 *
 * The "all records checked" rule is the same one `evidenceTier` applies to a single question, and
 * the two must stay in step: a part-checked topic whose questions all read "not yet checked"
 * cannot be the one thing on the page calling itself important.
 */
export function topicTier(t: TopicFrequency): EvidenceTier {
  if (t.verifiedAppearances >= 2 && t.verifiedAppearances === t.appearances && t.years.length >= 2) return "verified";
  if (t.appearances >= 2) return "recorded";
  return "none";
}

export interface BankSummary {
  questions: number;
  appearances: number;
  verifiedAppearances: number;
  /** Questions recorded in 2+ papers. */
  repeated: number;
  /** Of those, the ones whose records were checked. */
  repeatedVerified: number;
  boards: string[];
  years: number[];
}

export function summarize(questions: Question[]): BankSummary {
  const boards = new Set<string>();
  const years = new Set<number>();
  let appearances = 0, verifiedAppearances = 0, repeated = 0, repeatedVerified = 0;
  for (const q of questions) {
    appearances += q.appearanceCount;
    verifiedAppearances += q.verifiedCount;
    if (q.appearanceCount >= 2) repeated++;
    if (q.verifiedCount >= 2) repeatedVerified++;
    for (const b of q.boards) boards.add(b);
    for (const y of q.years) years.add(y);
  }
  return {
    questions: questions.length,
    appearances,
    verifiedAppearances,
    repeated,
    repeatedVerified,
    boards: [...boards].sort(),
    years: [...years].sort((a, b) => b - a),
  };
}
