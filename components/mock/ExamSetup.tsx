"use client";

// Steps 2–4 of starting a mock exam: board, examination type and (for a chapter-wise test)
// the chapter. The class and subject are already fixed by the page's route.
import { useMemo, useState } from "react";
import { AlertTriangle, BookOpen, Clock, ListChecks, Play } from "lucide-react";
import { BOARDS, getClass, type ClassId } from "@/lib/papers/taxonomy";
import { chaptersOf, offeredTypes } from "@/lib/mocks/blueprint";
import { EXAM_TYPES, examMinutes, examSize, type ExamConfig, type MockQuestion } from "@/lib/mocks/types";

export default function ExamSetup({
  classId,
  subject,
  subjectName,
  questions,
  onStart,
  busy,
  error,
  blockedReason,
}: {
  classId: ClassId;
  subject: string;
  subjectName: string;
  questions: MockQuestion[];
  onStart: (config: ExamConfig) => void;
  busy?: boolean;
  error?: string | null;
  /** Why starting is not possible right now (an unfinished exam elsewhere), if it is not. */
  blockedReason?: string | null;
}) {
  const chapters = useMemo(() => chaptersOf(questions), [questions]);
  const minPerChapter = EXAM_TYPES.find((t) => t.scope === "chapter")?.minQuestions ?? 3;
  const [board, setBoard] = useState(BOARDS[0].slug);
  const [examType, setExamType] = useState("board-pattern");
  // Start on a chapter that actually has enough questions, so the chapter test is never
  // disabled just because chapter 1 is still thin.
  const [chapter, setChapter] = useState((chapters.find((c) => c.count >= minPerChapter) ?? chapters[0])?.chapter ?? 1);

  const types = useMemo(() => offeredTypes(questions, chapter), [questions, chapter]);

  const selected = types.find((t) => t.def.slug === examType);
  const chapterCount = chapters.find((c) => c.chapter === chapter)?.count ?? 0;
  const chapterReady = selected?.def.scope !== "chapter" || chapterCount >= (selected?.def.minQuestions ?? 0);
  const canStart = !!selected?.available && chapterReady && !busy && !blockedReason;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-gray-900">2 · Choose your board</h2>
        <p className="mt-1 text-xs text-gray-500">
          The paper follows the Punjab board objective pattern. Your board is saved with the attempt so your history
          shows the board you are preparing for.
        </p>
        <select
          value={board}
          onChange={(e) => setBoard(e.target.value)}
          aria-label="Board"
          className="mt-3 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#2f855a] focus:outline-none sm:max-w-sm"
        >
          {BOARDS.map((b) => (
            <option key={b.slug} value={b.slug}>{b.name}</option>
          ))}
        </select>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-gray-900">3 · Choose the examination type</h2>
        <p className="mt-1 text-xs text-gray-500">
          {getClass(classId).label} {subjectName} · {questions.length} MCQs in the bank across {chapters.length} chapters.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {types.map(({ def, pool, available }) => {
            const active = def.slug === examType;
            const count = examSize(def, classId, pool);
            return (
              <button
                key={def.slug}
                type="button"
                disabled={!available}
                onClick={() => setExamType(def.slug)}
                aria-pressed={active}
                className={`rounded-xl border p-4 text-left transition ${
                  active ? "border-[#2f855a] bg-[#E8F3EA] ring-1 ring-[#2f855a]" : "border-gray-200 hover:border-gray-300"
                } ${!available ? "cursor-not-allowed opacity-50" : ""}`}
              >
                <span className="block text-sm font-semibold text-gray-900">{def.name}</span>
                <span className="mt-1 block text-xs text-gray-600">{def.blurb}</span>
                <span className="mt-2 flex flex-wrap items-center gap-3 text-[11px] font-medium text-gray-700">
                  <span className="inline-flex items-center gap-1"><ListChecks size={13} /> {available ? `${count} MCQs` : "not enough MCQs yet"}</span>
                  <span className="inline-flex items-center gap-1"><Clock size={13} /> {examMinutes(def, classId)} min</span>
                </span>
              </button>
            );
          })}
        </div>

        {selected?.def.scope === "chapter" && (
          <div className="mt-4 rounded-xl bg-gray-50 p-4">
            <label htmlFor="mock-chapter" className="block text-xs font-semibold uppercase tracking-wide text-gray-600">
              Chapter
            </label>
            <select
              id="mock-chapter"
              value={chapter}
              onChange={(e) => setChapter(Number(e.target.value))}
              className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#2f855a] focus:outline-none"
            >
              {chapters.map((c) => (
                <option key={c.chapter} value={c.chapter} disabled={c.count < (selected?.def.minQuestions ?? 3)}>
                  Chapter {c.chapter} – {c.chapterName} ({c.count} MCQs)
                </option>
              ))}
            </select>
            {!chapterReady ? (
              <p className="mt-2 inline-flex items-start gap-1.5 text-xs text-amber-700">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                This chapter has only {chapterCount} MCQ{chapterCount === 1 ? "" : "s"} so far. Pick another chapter or a
                whole-book test.
              </p>
            ) : (
              <p className="mt-2 text-xs text-gray-500">
                This chapter has {chapterCount} MCQs; the test will ask {Math.min(chapterCount, 5)} of them.
              </p>
            )}
          </div>
        )}
      </section>

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="text-sm text-gray-600">
          <p className="font-semibold text-gray-900">4 · Start the examination</p>
          <p className="mt-0.5 text-xs">
            {blockedReason
              ? blockedReason
              : selected?.available
                ? `${examSize(selected.def, classId, selected.pool)} MCQs · ${examMinutes(selected.def, classId)} minutes · 1 mark each · no negative marking`
                : "Choose an examination type that is available for this subject."}
          </p>
        </div>
        <button
          type="button"
          disabled={!canStart}
          onClick={() => onStart({ class: classId, subjects: [subject], board, examType, chapter: selected?.def.scope === "chapter" ? chapter : undefined })}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2f855a] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#276749] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Play size={16} /> {busy ? "Starting…" : "Start exam"}
        </button>
      </div>

      <p className="flex items-start gap-2 rounded-xl bg-gray-50 p-4 text-xs text-gray-600">
        <BookOpen size={16} className="mt-0.5 shrink-0 text-gray-400" />
        <span>
          These MCQs are written and checked by hand for the Punjab board syllabus. They are not extracted automatically
          from the scanned past papers in the archive — those remain PDFs and scans you read or download. Your attempts
          are saved on this device only.
        </span>
      </p>
    </div>
  );
}
