// Server-side access to the generated question bank. Client components must import from
// "@/lib/mocks/types", "@/lib/mocks/blueprint", "@/lib/mocks/scoring" or "@/lib/mocks/stats"
// so the whole bank never ships to the browser — only the subject a student is sitting does.
import bank from "@/data/mcqs.json";
import { SUBJECTS, type ClassId, type Subject } from "@/lib/papers/taxonomy";
import { allQuestions, chaptersFor, type Question } from "@/lib/questions";
import type { MockQuestion } from "./types";
import { chaptersOf } from "./blueprint";
import { EXAM_TYPES } from "./types";

export * from "./types";
export { chaptersOf, inScope, isOffered, offeredTypes, buildTest, BlueprintError, questionsOf } from "./blueprint";

const CURATED = bank.questions as MockQuestion[];

/**
 * MCQs recorded off real past papers (lib/questions) that are safe to grade: the question is an
 * MCQ, exactly one option is marked correct, and that key cites a source (`answerSource`), which
 * that bank only allows from a published marking scheme or solved paper. Everything else in that
 * bank — short and long questions, and MCQs with no cited key — is left out of examinations.
 */
function fromPaperBank(): MockQuestion[] {
  const out: MockQuestion[] = [];
  for (const q of allQuestions() as Question[]) {
    if (q.type !== "mcq" || !q.answerSource || !q.options?.length) continue;
    const correct = q.options.filter((o) => o.isCorrect);
    if (correct.length !== 1 || q.options.length < 3) continue;
    const chapter = chaptersFor(q.class, q.subject).find((c) => c.slug === q.chapter);
    const newest = q.appearances[0];
    out.push({
      id: `pq-${q.id}`,
      class: q.class,
      subject: q.subject,
      chapter: chapter?.number ?? 0,
      chapterName: chapter?.name ?? q.chapter,
      topic: q.topics[0],
      difficulty: "medium",
      marks: q.marks && q.marks > 0 ? q.marks : 1,
      stem: q.text,
      options: q.options.map((o) => ({ id: o.id, text: o.text })),
      answer: correct[0].id,
      explanation: q.answerSource ? `Answer key: ${q.answerSource}.` : undefined,
      origin: "past-paper",
      paperKey: newest?.paperKey,
    });
  }
  return out;
}

// One pool for the exam engine: the curated MCQ bank plus the gradable MCQs of the past-paper
// question bank. Both carry the same shape, so a test never has to know where a question came from.
const QUESTIONS: MockQuestion[] = [...CURATED, ...fromPaperBank()];

/** Hand-written MCQs, and those admitted from the provenance-tracked bank; the pages show both. */
export const curatedCount = () => CURATED.length;
export const fromPapersCount = () => QUESTIONS.length - CURATED.length;

export function questionsFor(classId: ClassId, subject?: string): MockQuestion[] {
  return QUESTIONS.filter((q) => q.class === classId && (!subject || q.subject === subject));
}

export const questionCount = (classId: ClassId, subject?: string) => questionsFor(classId, subject).length;

/** Subjects of a class that have questions, with their counts — what the subject picker lists. */
export function subjectsWithQuestions(classId: ClassId): (Subject & { count: number; chapters: number })[] {
  return SUBJECTS[classId]
    .map((s) => {
      const qs = questionsFor(classId, s.slug);
      return { ...s, count: qs.length, chapters: chaptersOf(qs).length };
    })
    .filter((s) => s.count > 0);
}

/** Every class that has at least one question in the bank. */
export const classesWithQuestions = (): ClassId[] => ([9, 10, 11, 12] as ClassId[]).filter((c) => questionCount(c) > 0);

/** Subjects of a class with enough questions for a full-length multi-subject paper. */
export function fullLengthSubjects(classId: ClassId): string[] {
  const def = EXAM_TYPES.find((t) => t.slug === "full-length")!;
  return subjectsWithQuestions(classId).filter((s) => s.count >= def.minQuestions).map((s) => s.slug);
}
