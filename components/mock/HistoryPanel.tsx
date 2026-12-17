"use client";

// Test history for this device: every mock exam that was submitted, with its marks, percentage,
// grade, time consumed and subject performance. Attempts are read from the student repository
// (lib/data), so they survive reloads and are included in the Settings export.
import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { BarChart3, ChevronDown, FileQuestion, Timer, Trash2, TrendingUp, Trophy } from "lucide-react";
import { Bar, Card, EmptyState, ErrorState, Skeleton } from "@/components/student/ui";
import { getRepo, useRepoQuery, type Attempt, type AttemptAnswer } from "@/lib/data";
import { getBoard, getClass, getSubject, type ClassId } from "@/lib/papers/taxonomy";
import { fmtDurationLong, getExamType, parseTestKey } from "@/lib/mocks/types";
import { averagePercent, gradeOf, PASS_PERCENT } from "@/lib/mocks/scoring";
import { questionMeta } from "@/lib/mocks/question-index";

interface Row {
  attempt: Attempt;
  class: ClassId;
  subjects: string[];
  subjectNames: string;
  board: string;
  examTypeName: string;
  chapter?: number;
  score: number;
  maxScore: number;
  percent: number;
  grade: string;
}

/** A finished mock exam: kind "quiz", a quizId that parses as a test key and a stored score. */
function toRow(a: Attempt): Row | null {
  if (a.kind !== "quiz" || !a.quizId || !a.finishedAt) return null;
  const key = parseTestKey(a.quizId);
  if (!key) return null;
  const score = a.score ?? 0;
  const maxScore = a.maxScore ?? 0;
  const percent = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  return {
    attempt: a,
    class: key.class,
    subjects: key.subjects,
    subjectNames: key.subjects.map((s) => getSubject(key.class, s)?.name ?? s).join(", "),
    board: getBoard(key.board)?.name ?? key.board,
    examTypeName: getExamType(key.examType)?.name ?? key.examType,
    chapter: key.chapter,
    score,
    maxScore,
    percent,
    grade: gradeOf(percent),
  };
}

export default function HistoryPanel() {
  const { data, loading, error, reload } = useRepoQuery((repo) => repo.attempts.list({ kind: "quiz" }));
  const rows = useMemo(() => (data ?? []).map(toRow).filter((r): r is Row => !!r), [data]);

  const summary = useMemo(() => {
    if (rows.length === 0) return null;
    const percents = rows.map((r) => r.percent);
    return {
      tests: rows.length,
      average: averagePercent(percents),
      best: Math.max(...percents),
      timeSec: rows.reduce((sum, r) => sum + (r.attempt.durationSec || 0), 0),
      passed: rows.filter((r) => r.percent >= PASS_PERCENT).length,
    };
  }, [rows]);

  /** Average percentage per subject across every attempt — the long-run subject performance. */
  const bySubject = useMemo(() => {
    const map = new Map<string, { label: string; attempts: number; marks: number; maxMarks: number }>();
    for (const r of rows) {
      for (const s of r.subjects) {
        const key = `${r.class}/${s}`;
        const row = map.get(key) ?? { label: `${getClass(r.class).label} ${getSubject(r.class, s)?.name ?? s}`, attempts: 0, marks: 0, maxMarks: 0 };
        row.attempts++;
        // A multi-subject paper divides its marks evenly between its subjects.
        row.marks += r.score / r.subjects.length;
        row.maxMarks += r.maxScore / r.subjects.length;
        map.set(key, row);
      }
    }
    return [...map.entries()]
      .map(([key, v]) => ({ key, ...v, percent: v.maxMarks > 0 ? Math.round((v.marks / v.maxMarks) * 100) : 0 }))
      .sort((a, b) => b.percent - a.percent);
  }, [rows]);

  if (loading) return <div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-40" /></div>;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<FileQuestion size={22} />}
        title="No mock tests attempted yet"
        body="Pick a class, subject and examination type to sit your first timed mock exam. Your results will appear here."
        cta={{ href: "/mock-tests", label: "Start a mock test" }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {summary && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryTile icon={<FileQuestion size={18} />} label="Tests attempted" value={`${summary.tests}`} sub={`${summary.passed} above ${PASS_PERCENT}%`} />
          <SummaryTile icon={<TrendingUp size={18} />} label="Average score" value={`${summary.average}%`} sub={`Grade ${gradeOf(summary.average)}`} />
          <SummaryTile icon={<Trophy size={18} />} label="Best score" value={`${summary.best}%`} sub={`Grade ${gradeOf(summary.best)}`} />
          <SummaryTile icon={<Timer size={18} />} label="Time in exams" value={fmtDurationLong(summary.timeSec)} sub="across all attempts" />
        </section>
      )}

      <Card title="Subject performance">
        <ul className="space-y-4">
          {bySubject.map((s) => (
            <li key={s.key}>
              <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                <span className="font-semibold text-gray-900">{s.label}</span>
                <span className="text-gray-600">{s.percent}% · {s.attempts} test{s.attempts > 1 ? "s" : ""}</span>
              </div>
              <Bar percent={s.percent} tone={s.percent >= 60 ? "emerald" : s.percent >= PASS_PERCENT ? "amber" : "sky"} />
            </li>
          ))}
        </ul>
      </Card>

      <Card title={`Test history (${rows.length})`}>
        <ol className="divide-y divide-gray-100">
          {rows.map((r) => (
            <HistoryRow key={r.attempt.id} row={r} onChanged={reload} />
          ))}
        </ol>
      </Card>
    </div>
  );
}

function HistoryRow({ row, onChanged }: { row: Row; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState<AttemptAnswer[] | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = useCallback(async () => {
    const next = !open;
    setOpen(next);
    if (next && !answers) {
      setBusy(true);
      try {
        setAnswers(await getRepo().attempts.answers(row.attempt.id));
      } finally {
        setBusy(false);
      }
    }
  }, [open, answers, row.attempt.id]);

  const chapters = useMemo(() => {
    if (!answers) return [];
    const map = new Map<string, { label: string; total: number; correct: number }>();
    for (const a of answers) {
      const meta = questionMeta(a.questionId);
      if (!meta) continue;
      const key = `${meta.subject}/${meta.chapter}`;
      const r = map.get(key) ?? { label: `Ch ${meta.chapter} · ${meta.chapterName}`, total: 0, correct: 0 };
      r.total++;
      if (a.isCorrect) r.correct++;
      map.set(key, r);
    }
    return [...map.entries()]
      .map(([key, v]) => ({ key, ...v, percent: v.total ? Math.round((v.correct / v.total) * 100) : 0 }))
      .sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));
  }, [answers]);

  const attempted = answers?.filter((a) => a.selectedOptionId).length ?? 0;
  const when = new Date(row.attempt.finishedAt ?? row.attempt.startedAt);

  const remove = async () => {
    await getRepo().attempts.remove(row.attempt.id);
    onChanged();
  };

  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <span
          className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl text-xs font-bold ${
            row.percent >= 60 ? "bg-[#E8F3EA] text-[#2f855a]" : row.percent >= PASS_PERCENT ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-600"
          }`}
        >
          {row.percent}%
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-gray-900">
            {getClass(row.class).label} {row.subjectNames} · {row.examTypeName}
            {row.chapter ? ` (Ch ${row.chapter})` : ""}
          </p>
          <p className="truncate text-xs text-gray-500">
            {row.score}/{row.maxScore} marks · Grade {row.grade} · {fmtDurationLong(row.attempt.durationSec)} · {row.board} ·{" "}
            {when.toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void toggle()}
          aria-expanded={open}
          className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
        >
          Details <ChevronDown size={14} className={open ? "rotate-180 transition" : "transition"} />
        </button>
      </div>

      {open && (
        <div className="mt-3 rounded-xl bg-gray-50 p-4">
          {busy && !answers ? (
            <Skeleton className="h-16" />
          ) : (
            <>
              <p className="text-xs text-gray-600">
                {attempted} of {answers?.length ?? 0} questions attempted ·{" "}
                {answers?.filter((a) => a.isCorrect).length ?? 0} correct ·{" "}
                {(answers?.filter((a) => a.selectedOptionId && !a.isCorrect).length ?? 0)} incorrect ·{" "}
                {(answers?.length ?? 0) - attempted} unattempted
              </p>
              {chapters.length > 0 && (
                <>
                  <h3 className="mt-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-500">
                    <BarChart3 size={13} /> Chapter performance
                  </h3>
                  <ul className="mt-2 space-y-2">
                    {chapters.map((c) => (
                      <li key={c.key}>
                        <div className="mb-1 flex items-baseline justify-between gap-3 text-[11px]">
                          <span className="truncate text-gray-700">{c.label}</span>
                          <span className="shrink-0 text-gray-500">{c.correct}/{c.total}</span>
                        </div>
                        <Bar percent={c.percent} tone={c.percent >= 60 ? "emerald" : c.percent >= PASS_PERCENT ? "amber" : "sky"} />
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href={`/mock-tests/${row.class}/${row.subjects[0]}`}
                  className="rounded-lg bg-[#2f855a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#276749]"
                >
                  Attempt again
                </Link>
                <button
                  type="button"
                  onClick={() => void remove()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  <Trash2 size={13} /> Delete this attempt
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function SummaryTile({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F3EA] text-[#2f855a]">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-gray-500">{label}</p>
        <p className="truncate text-lg font-bold text-gray-900">{value}</p>
        <p className="truncate text-[11px] text-gray-500">{sub}</p>
      </div>
    </div>
  );
}
