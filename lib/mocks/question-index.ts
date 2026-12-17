// Client-safe description of every question in the bank: class, subject, chapter and marks,
// without the stems or answers (data/mcq-index.json, ~13 KB). This is what lets the history
// pages break a stored attempt down by subject and chapter in the browser.
import index from "@/data/mcq-index.json";
import type { ClassId } from "@/lib/papers/taxonomy";
import { mcqChapters } from "./stats";

type Row = [number, string, number, number];
const ROWS = index.questions as unknown as Record<string, Row>;

export interface QuestionMeta { id: string; class: ClassId; subject: string; chapter: number; marks: number; chapterName: string }

export function questionMeta(id: string): QuestionMeta | null {
  const row = ROWS[id];
  if (!row) return null;
  const [cls, subject, chapter, marks] = row;
  const chapterName = mcqChapters(cls as ClassId, subject).find((c) => c.chapter === chapter)?.name ?? `Chapter ${chapter}`;
  return { id, class: cls as ClassId, subject, chapter, marks, chapterName };
}
