"use client";

// The question list. The server does the filtering and hands this component the questions it
// should show; the client part is bookmarks (device data) and the evidence disclosure.
//
// Every count a card shows is `appearanceCount` / `verifiedCount` from the manifest, and every
// card can be expanded to the individual records those counts are made of, each linking to the
// paper it cites. Nothing here may say "repeated" or "important" except through `evidenceTier`.
import { useMemo, useState } from "react";
import Link from "next/link";
import { Bookmark, BookmarkCheck, BookOpen, CheckCircle2, ChevronDown, ListChecks } from "lucide-react";
import { getBoard, getSubject, CLASSES } from "@/lib/papers/taxonomy";
import { getRepo, useRepoQuery } from "@/lib/data";
import {
  TYPE_LABELS,
  appearancePath,
  evidenceLabel,
  evidenceTier,
  type Chapter,
  type Question,
} from "@/lib/questions/model";
import { EmptyState, ErrorState } from "@/components/student/ui";

export default function QuestionList({ questions, chapters, initialSavedOnly = false }: { questions: Question[]; chapters: Chapter[]; initialSavedOnly?: boolean }) {
  const { data: saved, error } = useRepoQuery(async (repo) => new Set((await repo.questionBookmarks.list()).map((b) => b.questionId)), []);
  const [savedOnly, setSavedOnly] = useState(initialSavedOnly);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const chapterName = useMemo(
    () => new Map(chapters.map((c) => [c.slug, c.number ? `${c.number}. ${c.name}` : c.name])),
    [chapters],
  );
  const topicName = useMemo(
    () => new Map(chapters.flatMap((c) => c.topics.map((t) => [t.slug, t.name] as const))),
    [chapters],
  );

  const toggle = async (q: Question) => {
    setBusy(q.id); setActionError(null);
    try {
      await getRepo().questionBookmarks.toggle({ questionId: q.id, classId: q.class, subject: q.subject });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not save this question.");
    } finally {
      setBusy(null);
    }
  };

  const shown = savedOnly && saved ? questions.filter((q) => saved.has(q.id)) : questions;
  const savedCount = saved ? questions.filter((q) => saved.has(q.id)).length : 0;

  return (
    <section className="mx-auto max-w-5xl">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-gray-900">
          <ListChecks size={18} className="text-[#2f855a]" />
          {shown.length} question{shown.length === 1 ? "" : "s"}
        </h2>
        {!error && (
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-800">
            <input type="checkbox" checked={savedOnly} onChange={(e) => setSavedOnly(e.target.checked)} className="h-4 w-4 accent-[#2f855a]" />
            Saved only{savedCount > 0 && <span className="text-xs text-gray-500">({savedCount})</span>}
          </label>
        )}
      </header>

      {actionError && <div className="mb-4"><ErrorState message={actionError} /></div>}

      {shown.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={22} />}
          title={savedOnly ? "No saved questions here" : "No question matches this filter"}
          body={savedOnly ? "Use the bookmark button on a question to keep it for later." : "Try a wider filter, or another class and subject."}
        />
      ) : (
        <ul className="space-y-4">
          {shown.map((q) => {
            const tier = evidenceTier(q);
            const isSaved = saved?.has(q.id) ?? false;
            const badge =
              tier === "verified"
                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                : tier === "recorded"
                  ? "border-amber-300 bg-amber-50 text-amber-900"
                  : "border-gray-200 bg-gray-50 text-gray-600";

            return (
              <li key={q.id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wide">
                  <span className="rounded-full bg-[#E8F3EA] px-2 py-0.5 text-[#2f855a]">{TYPE_LABELS[q.type]}</span>
                  {q.marks != null && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-600">{q.marks} mark{q.marks === 1 ? "" : "s"}</span>}
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-600">
                    {CLASSES.find((c) => c.id === q.class)?.label} {getSubject(q.class, q.subject)?.name ?? q.subject}
                  </span>
                  <span className={`rounded-full border px-2 py-0.5 normal-case ${badge}`}>{evidenceLabel(q)}</span>
                </div>

                <p className="text-[15px] font-semibold leading-snug text-gray-900">{q.text}</p>
                {q.textUrdu && <p dir="rtl" lang="ur" className="mt-1 text-[15px] leading-relaxed text-gray-700">{q.textUrdu}</p>}

                {q.options && (
                  <ol className="mt-3 grid gap-1.5 sm:grid-cols-2">
                    {q.options.map((o) => (
                      <li key={o.id} className="flex items-start gap-2 rounded-lg bg-gray-50 px-3 py-1.5 text-sm text-gray-700">
                        <span className="font-semibold text-gray-500">({o.id})</span>
                        <span className="flex-1">{o.text}</span>
                        {o.isCorrect && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700" title={q.answerSource ? `Answer key: ${q.answerSource}` : undefined}>
                            <CheckCircle2 size={14} /> key
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
                {q.options?.some((o) => o.isCorrect) && q.answerSource && (
                  <p className="mt-2 text-[11px] text-gray-500">Answer key from {q.answerSource}.</p>
                )}
                {q.options && !q.options.some((o) => o.isCorrect) && (
                  <p className="mt-2 text-[11px] text-gray-500">No answer key is recorded for this MCQ, so no option is marked correct.</p>
                )}

                <p className="mt-3 text-xs text-gray-500">
                  {chapterName.get(q.chapter) ?? q.chapter}
                  {q.topics.length > 0 && <> · {q.topics.map((t) => topicName.get(t) ?? t).join(" · ")}</>}
                </p>

                <details className="group mt-3 rounded-xl bg-gray-50 p-3">
                  <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-gray-800">
                    <ChevronDown size={16} className="transition-transform group-open:rotate-180" />
                    Where it was recorded
                    <span className="font-normal text-gray-500">
                      {q.boards.length} board{q.boards.length === 1 ? "" : "s"} ·{" "}
                      {q.years.length === 1 ? q.years[0] : `${q.years[q.years.length - 1]}–${q.years[0]}`}
                    </span>
                  </summary>
                  <ul className="mt-3 divide-y divide-gray-200">
                    {q.appearances.map((a) => (
                      <li key={`${a.board}-${a.year}`} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-2 text-sm first:pt-0 last:pb-0">
                        <Link href={appearancePath(a)} className="font-semibold text-[#2f855a] hover:underline">
                          {getBoard(a.board)?.name ?? a.board} {a.year}
                        </Link>
                        {a.questionNo && <span className="text-gray-600">Q{a.questionNo}</span>}
                        {a.marks != null && <span className="text-gray-500">· {a.marks} mark{a.marks === 1 ? "" : "s"}</span>}
                        <span className={`ml-auto text-xs ${a.verifiedAt ? "text-emerald-700" : "text-amber-700"}`}>
                          {a.verifiedAt ? `checked ${a.verifiedAt}` : "not checked yet"}
                        </span>
                        {a.note && <p className="w-full text-[11px] text-gray-500">{a.note}</p>}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[11px] text-gray-500">
                    Open a paper to confirm a record for yourself — that link is the evidence behind the count above.
                  </p>
                </details>

                <div className="mt-3 flex items-center gap-2 border-t border-gray-100 pt-3">
                  {!error && (
                    <button
                      type="button"
                      disabled={busy === q.id}
                      onClick={() => toggle(q)}
                      aria-pressed={isSaved}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition disabled:opacity-60 ${isSaved ? "border-amber-300 bg-amber-50 text-amber-800" : "border-gray-200 bg-white text-gray-700 hover:border-amber-300"}`}
                    >
                      {isSaved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />} {isSaved ? "Saved" : "Save question"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
