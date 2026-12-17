// Server-side access to the generated question bank. Client components must import from
// "@/lib/questions/model" and "@/lib/questions/stats" instead, so data/questions.json never
// ships to the browser — the same split the paper manifest uses.
import manifest from "@/data/questions.json";
import { SUBJECTS, type ClassId } from "@/lib/papers/taxonomy";
import type { Chapter, Question, QuestionBank, QuestionFilter } from "./model";
import { filterQuestions } from "./model";

export * from "./model";

const BANKS = manifest.banks as unknown as QuestionBank[];
const ALL: Question[] = BANKS.flatMap((b) => b.questions);

export function allBanks(): QuestionBank[] { return BANKS; }
export function allQuestions(): Question[] { return ALL; }

export function bankFor(classId: ClassId, subject: string): QuestionBank | undefined {
  return BANKS.find((b) => b.class === classId && b.subject === subject);
}

export function questionsFor(classId: ClassId, subject?: string): Question[] {
  return ALL.filter((q) => q.class === classId && (!subject || q.subject === subject));
}

export function findQuestion(id: string): Question | undefined {
  return ALL.find((q) => q.id === id);
}

/** Chapters of one bank, or every chapter across the banks a filter selects (deduped by slug). */
export function chaptersFor(classId?: ClassId, subject?: string): Chapter[] {
  const banks = BANKS.filter((b) => (!classId || b.class === classId) && (!subject || b.subject === subject));
  const seen = new Map<string, Chapter>();
  for (const b of banks) for (const c of b.chapters) if (!seen.has(c.slug)) seen.set(c.slug, c);
  return [...seen.values()].sort((a, b) => (a.number ?? 99) - (b.number ?? 99) || a.name.localeCompare(b.name));
}

/** Run a filter across the whole bank. */
export function queryQuestions(f: QuestionFilter): Question[] {
  return filterQuestions(ALL, f);
}

/** Class + subject pairs that have a bank, in taxonomy order, for the filter controls. */
export function coverage(): { class: ClassId; subject: string; subjectName: string; questions: number; status: QuestionBank["status"] }[] {
  return BANKS.map((b) => ({
    class: b.class,
    subject: b.subject,
    subjectName: SUBJECTS[b.class].find((s) => s.slug === b.subject)?.name ?? b.subject,
    questions: b.questions.length,
    status: b.status,
  })).sort((a, b) => a.class - b.class || a.subjectName.localeCompare(b.subjectName));
}

/** Subjects of one class that have a bank. */
export function subjectsWithQuestions(classId: ClassId): string[] {
  return BANKS.filter((b) => b.class === classId).map((b) => b.subject);
}

/** Boards that appear anywhere in the questions given — used to build the board filter honestly. */
export function boardsIn(questions: Question[]): string[] {
  const s = new Set<string>();
  for (const q of questions) for (const b of q.boards) s.add(b);
  return [...s].sort();
}
