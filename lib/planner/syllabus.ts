// Turning what a student types into chapters and topics. Pure text handling, no storage.
//
// Chapter *names* are deliberately not bundled: Punjab Board textbooks differ by edition and a
// guessed chapter list would send students down the wrong syllabus. They paste their book's
// index, add chapters one by one, or generate numbered placeholders and rename them.
import type { Upsert } from "@/lib/data/repo";
import type { StudyChapter, StudyTopic } from "@/lib/data/types";

export interface ParsedChapter { name: string; number: number | null }

/** One chapter per non-empty line. A leading number ("3. Dynamics", "3) Dynamics") is kept. */
export function parseChapterLines(text: string): ParsedChapter[] {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^(\d{1,2})\s*[).:–-]\s*(.+)$/);
      return m ? { name: m[2].trim(), number: Number(m[1]) } : { name: line, number: null };
    })
    .filter((c) => c.name.length > 0);
}

/** One topic per non-empty line, with any bullet or numbering stripped. */
export function parseTopicLines(text: string): string[] {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^[-*••]\s*/, "").replace(/^\d{1,2}\s*[).:]\s*/, "").trim())
    .filter(Boolean);
}

export function chapterRows(planId: string, subject: string, parsed: ParsedChapter[], startOrder = 0): Upsert<StudyChapter>[] {
  return parsed.map((c, i) => ({
    planId, subject,
    name: c.name,
    number: c.number ?? startOrder + i + 1,
    order: startOrder + i,
  }));
}

/** "Chapter 1 … Chapter n" placeholders, for a student who knows the count but not the names yet. */
export function numberedChapters(planId: string, subject: string, count: number, startOrder = 0): Upsert<StudyChapter>[] {
  const n = Math.max(1, Math.min(60, Math.round(count) || 1));
  return Array.from({ length: n }, (_, i) => ({
    planId, subject, name: `Chapter ${startOrder + i + 1}`, number: startOrder + i + 1, order: startOrder + i,
  }));
}

export function topicRows(
  chapter: Pick<StudyChapter, "id" | "planId" | "subject">,
  titles: string[],
  minutes: number,
  startOrder = 0,
): Upsert<StudyTopic>[] {
  return titles.map((title, i) => ({
    planId: chapter.planId,
    chapterId: chapter.id,
    subject: chapter.subject,
    title,
    estimatedMinutes: Math.max(5, Math.round(minutes) || 40),
    difficulty: 2 as const,
    status: "pending" as const,
    order: startOrder + i,
  }));
}

/**
 * Standard study passes for a chapter. These are *activities*, not syllabus content, so they fit
 * any board and any edition — which is exactly why they are safe to ship.
 */
export const TOPIC_TEMPLATES: Record<string, string[]> = {
  "Science / Maths": ["Read & understand the concepts", "Solved examples", "Exercise questions", "Numericals / problems", "Short & long questions", "MCQs and past-paper questions"],
  "Theory subject": ["Read the chapter", "Key definitions & notes", "Short questions", "Long questions", "MCQs and past-paper questions"],
  "Language": ["Read the lesson", "Vocabulary & meanings", "Summary / central idea", "Grammar & translation", "Questions and past-paper practice"],
  "Minimal": ["Study the chapter", "Practice questions"],
};

/** Template that usually suits a subject slug, as the pre-selected option. */
export function templateFor(subjectSlug: string): string {
  if (/math|physic|chemist|account|statistic|computer/.test(subjectSlug)) return "Science / Maths";
  if (/english|urdu|punjabi|arabic/.test(subjectSlug)) return "Language";
  return "Theory subject";
}

/** Label for a past-paper topic, e.g. "Solve 2023 Lahore paper". */
export const paperTopicTitle = (year: number, boardName: string) => `Solve ${year} ${boardName} paper`;
