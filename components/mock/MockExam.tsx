"use client";

// Owns one mock examination from selection to result: builds the paper, creates the attempt in
// the student repository, keeps the running exam in localStorage so a reload cannot destroy it,
// grades on submit and stores the attempt with one answer row per question.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, PlayCircle, Trash2 } from "lucide-react";
import { getRepo } from "@/lib/data";
import { buildTest, BlueprintError, questionsOf } from "@/lib/mocks/blueprint";
import { gradeTest, type AnswerMap, type ExamResult as Result } from "@/lib/mocks/scoring";
import { clearSession, elapsedSec, loadSession, newSession, remainingSec, saveSession, type ExamSession } from "@/lib/mocks/session";
import type { ExamConfig, MockQuestion, MockTest } from "@/lib/mocks/types";
import type { ClassId } from "@/lib/papers/taxonomy";
import ExamRunner from "./ExamRunner";
import ExamResult from "./ExamResult";
import ExamSetup from "./ExamSetup";

type Phase = "setup" | "running" | "result";

export default function MockExam({
  classId,
  subject,
  subjectName,
  questions,
}: {
  classId: ClassId;
  subject: string;
  subjectName: string;
  questions: MockQuestion[];
}) {
  const [phase, setPhase] = useState<Phase>("setup");
  const [session, setSession] = useState<ExamSession | null>(null);
  const [result, setResult] = useState<{ test: MockTest; result: Result } | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [current, setCurrent] = useState(0);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** A saved exam that belongs to another subject; offered as a link rather than resumed here. */
  const [otherSession, setOtherSession] = useState<ExamSession | null>(null);
  const submitting = useRef(false);

  const test = session?.test ?? null;
  const testQuestions = useMemo(() => (test ? questionsOf(test) : []), [test]);

  /**
   * Grade the paper, store the attempt, then show the result. The saved session is cleared only
   * after the repository has the attempt: a tab closed halfway through the writes still holds a
   * resumable exam, which is recoverable, instead of nothing at all.
   */
  const finish = useCallback(async (s: ExamSession, auto: boolean) => {
    if (submitting.current) return;
    submitting.current = true;
    const spent = Math.min(elapsedSec(s), s.test.durationSec);
    const graded = gradeTest(s.test, s.answers, auto ? s.test.durationSec : spent);
    try {
      const repo = getRepo();
      // One row per question — including the ones left blank — so history can show the
      // attempted / unattempted split and the chapter breakdown later.
      for (const q of graded.questions) {
        await repo.attempts.answer(s.attemptId, {
          questionId: q.question.id,
          selectedOptionId: q.selected,
          isCorrect: q.status === "correct",
        });
      }
      await repo.attempts.finish(s.attemptId, {
        durationSec: graded.timeConsumedSec,
        score: graded.obtainedMarks,
        maxScore: graded.totalMarks,
      });
    } catch (e) {
      // The result below is still correct; only the saved history is affected.
      setError(e instanceof Error ? e.message : "This result could not be saved to your test history.");
    } finally {
      clearSession();
      setSession(null);
      setResult({ test: s.test, result: graded });
      setPhase("result");
      submitting.current = false;
    }
  }, []);

  /**
   * Throw away an exam that will never be finished: the stored session AND the unfinished
   * Attempt row it created, so no orphan rows accumulate in the repository or in a backup.
   */
  const discard = useCallback(async (s: ExamSession) => {
    clearSession();
    setOtherSession(null);
    try {
      await getRepo().attempts.remove(s.attemptId);
    } catch {
      // The exam is gone from this device either way; a stale row is not worth blocking on.
    }
  }, []);

  // Restore an exam that was in progress when the tab was closed or reloaded.
  useEffect(() => {
    const saved = loadSession();
    if (!saved) return;
    const isThisSubject = saved.test.config.class === classId && saved.test.config.subjects.includes(subject);
    if (!isThisSubject) { setOtherSession(saved); return; }
    if (remainingSec(saved) === 0) { void finish(saved, true); return; }
    setSession(saved);
    setRemaining(remainingSec(saved));
    setSeen(new Set(Object.keys(saved.answers)));
    setPhase("running");
  }, [classId, subject, finish]);

  // Countdown. Uses the stored end time, so time passes even if the tab was in the background.
  useEffect(() => {
    if (phase !== "running" || !session) return;
    const tick = () => {
      const left = remainingSec(session);
      setRemaining(left);
      if (left === 0) void finish(session, true);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [phase, session, finish]);

  const update = useCallback((patch: Partial<ExamSession>) => {
    setSession((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      saveSession(next);
      return next;
    });
  }, []);

  const start = async (config: ExamConfig) => {
    // An unfinished exam is never overwritten silently: the student resumes or discards it first
    // (the banner below), and that choice also disposes of its attempt row.
    if (otherSession) return;
    setBusy(true);
    setError(null);
    try {
      const built = buildTest({ config, banks: { [subject]: questions } });
      // Defensive: a session that slipped past the restore effect would otherwise be replaced
      // in storage and leave its attempt row unfinished for ever.
      const stale = loadSession();
      if (stale) await discard(stale);
      const attempt = await getRepo().attempts.start({ kind: "quiz", quizId: built.key });
      const s = newSession(attempt.id, built);
      saveSession(s);
      setSession(s);
      setRemaining(remainingSec(s));
      setSeen(new Set());
      setCurrent(0);
      setResult(null);
      setPhase("running");
    } catch (e) {
      setError(e instanceof BlueprintError || e instanceof Error ? e.message : "This test could not be started.");
    } finally {
      setBusy(false);
    }
  };

  const go = (index: number) => {
    const clamped = Math.max(0, Math.min(testQuestions.length - 1, index));
    setCurrent(clamped);
    const q = testQuestions[clamped];
    if (q) setSeen((prev) => (prev.has(q.id) ? prev : new Set(prev).add(q.id)));
  };

  // Mark the first question as visited once the paper opens.
  useEffect(() => {
    if (phase === "running" && testQuestions[current]) {
      const id = testQuestions[current].id;
      setSeen((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
    }
  }, [phase, current, testQuestions]);

  if (phase === "result" && result) {
    return (
      <>
        {error && (
          <p role="alert" className="mx-auto mb-4 flex max-w-5xl items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" /> {error}
          </p>
        )}
        <ExamResult
          test={result.test}
          result={result.result}
          onRetry={() => { setResult(null); setError(null); setPhase("setup"); }}
        />
      </>
    );
  }

  if (phase === "running" && session && test) {
    const answers: AnswerMap = session.answers;
    const marked = new Set(session.marked);
    return (
      <ExamRunner
        test={test}
        questions={testQuestions}
        current={current}
        answers={answers}
        marked={marked}
        seen={seen}
        remaining={remaining}
        onSelect={(questionId, optionId) => update({ answers: { ...answers, [questionId]: optionId } })}
        onClear={(questionId) => {
          const next = { ...answers };
          delete next[questionId];
          update({ answers: next });
        }}
        onToggleMark={(questionId) =>
          update({ marked: marked.has(questionId) ? session.marked.filter((id) => id !== questionId) : [...session.marked, questionId] })
        }
        onGo={go}
        onSubmit={() => void finish(session, false)}
      />
    );
  }

  return (
    <>
      {otherSession && (
        <div className="mx-auto mb-6 flex max-w-3xl flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle size={18} className="shrink-0" />
          <span className="flex-1">
            You have an unfinished exam: <strong>{otherSession.test.title}</strong>. Resume it or discard it before
            starting a new one — only one paper can be in progress at a time.
          </span>
          <Link
            href={`/mock-tests/${otherSession.test.config.class}/${otherSession.test.config.subjects[0]}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
          >
            <PlayCircle size={14} /> Resume it
          </Link>
          <button
            type="button"
            onClick={() => void discard(otherSession)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
          >
            <Trash2 size={14} /> Discard it
          </button>
        </div>
      )}
      <ExamSetup
        classId={classId}
        subject={subject}
        subjectName={subjectName}
        questions={questions}
        onStart={(config) => void start(config)}
        busy={busy}
        error={error}
        blockedReason={otherSession ? `Finish or discard “${otherSession.test.title}” before starting another paper.` : null}
      />
    </>
  );
}
