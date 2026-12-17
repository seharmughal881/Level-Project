"use client";

// The examination hall screen: one question at a time, a live countdown, the question palette,
// marking for review and navigation. It holds no state of its own beyond the submit dialog —
// MockExam owns the attempt so a reload can restore it.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, Eraser, Flag, Send, Timer } from "lucide-react";
import { fmtDuration, type MockQuestion, type MockTest } from "@/lib/mocks/types";
import Palette from "./Palette";

/** Keep Tab inside the dialog, close it on Escape, and give focus back to where it came from. */
function useModal(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    // Remember where focus came from, but only if it was a real control: a dialog opened by a
    // scripted click leaves focus on <body>, and handing focus back to <body> helps nobody.
    const active = document.activeElement as HTMLElement | null;
    opener.current = active && active !== document.body ? active : null;
    const focusables = () =>
      [...(ref.current?.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? [])].filter(
        (el) => !el.hasAttribute("disabled"),
      );
    focusables()[0]?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
      if (e.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !ref.current?.contains(active))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      if (opener.current?.isConnected) opener.current.focus();
    };
  }, [open, onClose]);

  return ref;
}

export default function ExamRunner({
  test,
  questions,
  current,
  answers,
  marked,
  seen,
  remaining,
  onSelect,
  onToggleMark,
  onClear,
  onGo,
  onSubmit,
}: {
  test: MockTest;
  questions: MockQuestion[];
  current: number;
  answers: Record<string, string | undefined>;
  marked: Set<string>;
  seen: Set<string>;
  remaining: number;
  onSelect: (questionId: string, optionId: string) => void;
  onToggleMark: (questionId: string) => void;
  onClear: (questionId: string) => void;
  onGo: (index: number) => void;
  onSubmit: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const closeDialog = useCallback(() => setConfirming(false), []);
  const dialogRef = useModal(confirming, closeDialog);
  const q = questions[current];
  const answeredCount = useMemo(() => questions.filter((x) => answers[x.id]).length, [questions, answers]);
  const low = remaining <= 60;

  // Keyboard: 1–5 answer, ← → move, M marks the question for review.
  useEffect(() => {
    if (confirming) return;
    const onKey = (e: KeyboardEvent) => {
      // Cmd/Ctrl+1…4 switches browser tabs and Alt+← goes back: never read those as answers.
      // Shift is in the list too — a shifted digit is a different character on a real keyboard.
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const el = e.target as HTMLElement | null;
      if (el && ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) return;
      const n = Number(e.key);
      if (n >= 1 && n <= q.options.length) { onSelect(q.id, q.options[n - 1].id); return; }
      if (e.key === "ArrowRight" && current < questions.length - 1) onGo(current + 1);
      else if (e.key === "ArrowLeft" && current > 0) onGo(current - 1);
      else if (e.key.toLowerCase() === "m") onToggleMark(q.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [q, current, questions.length, confirming, onSelect, onGo, onToggleMark]);

  return (
    <div className="mx-auto w-full max-w-6xl">
      <header className="sticky top-0 z-30 -mx-4 mb-6 border-b border-gray-200 bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold text-gray-900 sm:text-base">{test.title}</h1>
            <p className="text-xs text-gray-500">
              Question {current + 1} of {questions.length} · {answeredCount} answered · {test.totalMarks} marks
            </p>
          </div>
          <div className="flex items-center gap-3">
            <p
              role="timer"
              aria-live="off"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-sm font-bold tabular-nums ${
                low ? "animate-pulse bg-red-50 text-red-700" : "bg-[#E8F3EA] text-[#2f855a]"
              }`}
            >
              <Timer size={16} /> {fmtDuration(remaining)}
            </p>
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2f855a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#276749]"
            >
              <Send size={15} /> Submit
            </button>
          </div>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_240px]">
        <div>
          <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] font-medium">
              <span className="rounded-full bg-[#E8F3EA] px-2.5 py-1 text-[#2f855a]">{q.subject.replace(/-/g, " ")}</span>
              <span className="rounded-full bg-gray-100 px-2.5 py-1 text-gray-600">Ch {q.chapter} · {q.chapterName}</span>
              <span className="rounded-full bg-gray-100 px-2.5 py-1 text-gray-600">{q.marks} mark{q.marks > 1 ? "s" : ""}</span>
            </div>

            <h2 className="text-base font-semibold leading-relaxed text-gray-900 sm:text-lg">
              <span className="mr-2 text-[#2f855a]">Q{current + 1}.</span>
              {q.stem}
            </h2>

            <fieldset className="mt-5 space-y-2.5">
              <legend className="sr-only">Options for question {current + 1}</legend>
              {q.options.map((o, i) => {
                const picked = answers[q.id] === o.id;
                return (
                  <label
                    key={o.id}
                    // The input itself is visually hidden, so the label shows the focus ring —
                    // without it, arrow keys move the radio selection with nothing on screen.
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#2f855a] has-[:focus-visible]:ring-offset-2 ${
                      picked ? "border-[#2f855a] bg-[#E8F3EA]" : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`q-${q.id}`}
                      value={o.id}
                      checked={picked}
                      onChange={() => onSelect(q.id, o.id)}
                      className="sr-only"
                    />
                    <span
                      aria-hidden
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                        picked ? "border-[#2f855a] bg-[#2f855a] text-white" : "border-gray-300 text-gray-600"
                      }`}
                    >
                      {String.fromCharCode(65 + i)}
                    </span>
                    <span className="pt-0.5 text-sm text-gray-800">{o.text}</span>
                  </label>
                );
              })}
            </fieldset>

            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4">
              <button
                type="button"
                onClick={() => onToggleMark(q.id)}
                aria-pressed={marked.has(q.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                  marked.has(q.id) ? "border-purple-400 bg-purple-100 text-purple-800" : "border-gray-300 text-gray-700 hover:bg-gray-50"
                }`}
              >
                <Flag size={14} /> {marked.has(q.id) ? "Marked for review" : "Mark for review"}
              </button>
              <button
                type="button"
                onClick={() => onClear(q.id)}
                disabled={!answers[q.id]}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
              >
                <Eraser size={14} /> Clear response
              </button>
              <span className="ml-auto hidden text-[11px] text-gray-400 sm:block">Keys: 1–{q.options.length} answer · ← → move · M mark</span>
            </div>
          </article>

          <nav className="mt-4 flex items-center justify-between gap-3" aria-label="Question navigation">
            <button
              type="button"
              onClick={() => onGo(current - 1)}
              disabled={current === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
            >
              <ChevronLeft size={16} /> Previous
            </button>
            {current === questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2f855a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#276749]"
              >
                Review & submit <Send size={15} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onGo(current + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-gray-800"
              >
                Next <ChevronRight size={16} />
              </button>
            )}
          </nav>
        </div>

        <aside className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm lg:sticky lg:top-24 lg:self-start">
          <h2 className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-500">Question palette</h2>
          <Palette questions={questions} current={current} answers={answers} marked={marked} seen={seen} onJump={onGo} />
        </aside>
      </div>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="submit-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 id="submit-title" className="text-lg font-bold text-gray-900">Submit this paper?</h2>
            <p className="mt-1 text-sm text-gray-600">Once submitted you cannot change your answers.</p>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#E8F3EA] p-3">
                <dt className="text-[11px] font-medium text-gray-600">Answered</dt>
                <dd className="text-xl font-bold text-[#2f855a]">{answeredCount}</dd>
              </div>
              <div className="rounded-xl bg-amber-50 p-3">
                <dt className="text-[11px] font-medium text-gray-600">Unanswered</dt>
                <dd className="text-xl font-bold text-amber-700">{questions.length - answeredCount}</dd>
              </div>
              <div className="rounded-xl bg-purple-50 p-3">
                <dt className="text-[11px] font-medium text-gray-600">Marked</dt>
                <dd className="text-xl font-bold text-purple-700">{marked.size}</dd>
              </div>
            </dl>
            {questions.length - answeredCount > 0 && (
              <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                Unanswered questions are counted as unattempted and score zero.
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={closeDialog} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                Keep attempting
              </button>
              <button type="button" onClick={() => { setConfirming(false); onSubmit(); }} className="rounded-lg bg-[#2f855a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#276749]">
                Submit paper
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
