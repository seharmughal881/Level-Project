"use client";

// The result card shown the moment a paper is submitted: marks, percentage, grade, the
// correct / incorrect / unattempted split, time consumed, subject and chapter performance,
// and a question-by-question review with the correct answer and a short explanation.
import { useState } from "react";
import Link from "next/link";
import { BarChart3, Check, CircleSlash, Clock, History, RotateCcw, Target, X } from "lucide-react";
import { Bar, ProgressRing } from "@/components/student/ui";
import { getBoard, getClass } from "@/lib/papers/taxonomy";
import { fmtDurationLong, type MockTest } from "@/lib/mocks/types";
import { PASS_PERCENT, weakestChapters, type ExamResult as Result } from "@/lib/mocks/scoring";

const toneFor = (percent: number) => (percent >= 60 ? "emerald" : percent >= PASS_PERCENT ? "amber" : "sky") as "emerald" | "amber" | "sky";

export default function ExamResult({ test, result, onRetry }: { test: MockTest; result: Result; onRetry: () => void }) {
  const [filter, setFilter] = useState<"all" | "correct" | "incorrect" | "unattempted">("all");
  const rows = filter === "all" ? result.questions : result.questions.filter((r) => r.status === filter);
  const passed = result.percent >= PASS_PERCENT;
  const weak = weakestChapters(result);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-col items-center gap-6 bg-gradient-to-br from-[#2f855a] to-teal-600 p-6 text-white sm:flex-row sm:p-8">
          <div className="rounded-2xl bg-white/10 p-4">
            <ProgressRing percent={result.percent} label="score" />
          </div>
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-100">Result</p>
            <h1 className="mt-1 text-xl font-bold sm:text-2xl">{test.title}</h1>
            <p className="mt-1 text-sm text-emerald-50">
              {getClass(test.config.class).title} · {getBoard(test.config.board)?.name ?? test.config.board} pattern
            </p>
            <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
              Grade {result.grade} · {passed ? "Pass" : `Below the ${PASS_PERCENT}% pass mark`}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-2 divide-x divide-y divide-gray-100 border-t border-gray-100 sm:grid-cols-4">
          <Stat label="Obtained marks" value={`${result.obtainedMarks}`} sub={`out of ${result.totalMarks}`} />
          <Stat label="Percentage" value={`${result.percent}%`} sub={`Grade ${result.grade}`} />
          <Stat label="Time consumed" value={fmtDurationLong(result.timeConsumedSec)} sub={`of ${fmtDurationLong(result.timeAllowedSec)} allowed`} icon={<Clock size={14} />} />
          <Stat label="Questions" value={`${result.totalQuestions}`} sub={`${result.correct} correct`} icon={<Target size={14} />} />
        </dl>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <Tile tone="emerald" icon={<Check size={18} />} label="Correct answers" value={result.correct} total={result.totalQuestions} />
        <Tile tone="red" icon={<X size={18} />} label="Incorrect answers" value={result.incorrect} total={result.totalQuestions} />
        <Tile tone="amber" icon={<CircleSlash size={18} />} label="Unattempted" value={result.unattempted} total={result.totalQuestions} />
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-semibold text-gray-900">
          <BarChart3 size={18} className="text-[#2f855a]" /> Subject performance
        </h2>
        <ul className="mt-4 space-y-4">
          {result.subjects.map((s) => (
            <li key={s.key}>
              <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                <span className="font-semibold text-gray-900">{s.label}</span>
                <span className="text-gray-600">
                  {s.marks}/{s.maxMarks} marks · <strong className="text-gray-900">{s.percent}%</strong>
                </span>
              </div>
              <Bar percent={s.percent} tone={toneFor(s.percent)} />
              <p className="mt-1 text-xs text-gray-500">
                {s.correct} correct · {s.incorrect} incorrect · {s.unattempted} unattempted
              </p>
            </li>
          ))}
        </ul>

        {result.chapters.length > 1 && (
          <>
            <h3 className="mt-6 text-sm font-semibold text-gray-900">Chapter-wise breakdown</h3>
            <ul className="mt-3 space-y-3">
              {result.chapters.map((c) => (
                <li key={c.key}>
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
                    <span className="truncate font-medium text-gray-700">{c.label}</span>
                    <span className="shrink-0 text-gray-500">{c.correct}/{c.total}</span>
                  </div>
                  <Bar percent={c.percent} tone={toneFor(c.percent)} />
                </li>
              ))}
            </ul>
          </>
        )}

        {weak.length > 0 && (
          <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
            <strong className="font-semibold">Revise next:</strong> {weak.map((c) => c.label).join(", ")}. Open the past
            papers for these chapters and attempt this test again.
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-gray-900">Question review</h2>
          <div className="flex flex-wrap gap-1 rounded-lg bg-gray-100 p-1 text-xs font-medium">
            {([
              ["all", `All ${result.totalQuestions}`],
              ["correct", `Correct ${result.correct}`],
              ["incorrect", `Incorrect ${result.incorrect}`],
              ["unattempted", `Unattempted ${result.unattempted}`],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                aria-pressed={filter === key}
                className={`rounded-md px-2.5 py-1.5 transition ${filter === key ? "bg-white text-[#2f855a] shadow-sm" : "text-gray-600 hover:text-gray-900"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <ol className="mt-4 space-y-4">
          {rows.map((r) => {
            const correctOption = r.question.options.find((o) => o.id === r.question.answer);
            const chosen = r.question.options.find((o) => o.id === r.selected);
            return (
              <li key={r.question.id} className="rounded-xl border border-gray-200 p-4">
                <div className="flex items-start gap-2">
                  <span
                    className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                      r.status === "correct" ? "bg-[#2f855a]" : r.status === "incorrect" ? "bg-red-500" : "bg-amber-500"
                    }`}
                    aria-hidden
                  >
                    {r.status === "correct" ? "✓" : r.status === "incorrect" ? "✕" : "–"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-gray-900">
                      Q{r.index + 1}. {r.question.stem}
                    </p>
                    <p className="mt-2 text-xs text-gray-600">
                      <span className="font-semibold text-[#2f855a]">Correct:</span> {correctOption?.text}
                    </p>
                    {r.status === "incorrect" && (
                      <p className="mt-1 text-xs text-red-700">
                        <span className="font-semibold">Your answer:</span> {chosen?.text}
                      </p>
                    )}
                    {r.status === "unattempted" && <p className="mt-1 text-xs text-amber-700">You did not attempt this question.</p>}
                    {r.question.explanation && <p className="mt-2 rounded-lg bg-gray-50 p-2.5 text-xs text-gray-600">{r.question.explanation}</p>}
                    <p className="mt-2 text-[11px] text-gray-400">Ch {r.question.chapter} · {r.question.chapterName}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-2 rounded-lg bg-[#2f855a] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#276749]">
          <RotateCcw size={16} /> Attempt another test
        </button>
        <Link href="/mock-tests/history" className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
          <History size={16} /> My test history
        </Link>
        <Link
          href={`/past-papers/${test.config.class}/${test.config.subjects[0]}`}
          className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          Past papers for this subject
        </Link>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, icon }: { label: string; value: string; sub?: string; icon?: React.ReactNode }) {
  return (
    <div className="p-4 text-center">
      <dt className="flex items-center justify-center gap-1 text-[11px] font-medium uppercase tracking-wide text-gray-500">
        {icon} {label}
      </dt>
      <dd className="mt-1 text-xl font-bold text-gray-900">{value}</dd>
      {sub && <p className="text-[11px] text-gray-500">{sub}</p>}
    </div>
  );
}

function Tile({ tone, icon, label, value, total }: { tone: "emerald" | "red" | "amber"; icon: React.ReactNode; label: string; value: number; total: number }) {
  const styles = {
    emerald: "bg-[#E8F3EA] text-[#2f855a]",
    red: "bg-red-50 text-red-600",
    amber: "bg-amber-50 text-amber-600",
  }[tone];
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${styles}`}>{icon}</span>
      <div>
        <p className="text-xs font-medium text-gray-500">{label}</p>
        <p className="text-xl font-bold text-gray-900">
          {value}
          <span className="text-sm font-medium text-gray-400"> / {total}</span>
        </p>
      </div>
    </div>
  );
}
