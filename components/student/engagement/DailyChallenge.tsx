"use client";

// The Daily Question Challenge.
//
// The questions are real board questions from the past-paper question bank, fetched for the
// student's own class, subjects and local date. Two kinds arrive:
//
//   • Auto-marked — an MCQ whose correct option the bank can cite from a marking scheme. The
//     student picks, and the answer is marked immediately.
//   • Self-marked — a short or long question, which is most of a real paper. There is no answer
//     key to grade against and the bank will not invent one, so the student attempts it, reads how
//     often it has come up, and tells us honestly whether they could answer it. That self-rating is
//     recorded and reported as a self-rating, never as a score.
//
// One challenge per day. Finishing it is what the streak and the challenge badges count.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Check, CircleHelp, ExternalLink, RotateCcw, Sparkles, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { getRepo, useRepoQuery, type StudentProfile } from "@/lib/data";
import type { Attempt, AttemptAnswer } from "@/lib/data/types";
import {
  SELF_CONFIDENT, SELF_UNSURE, challengeQuizId, isAutoMarked, isSelfRating, todayKey,
  type ChallengeQuestion, type DailyChallenge as DailyChallengeData,
} from "@/lib/engagement";
import { Card, EmptyState, ErrorState, Skeleton } from "../ui";
import { Nudge } from "./ui";

type Phase = "intro" | "playing" | "done";

export default function DailyChallenge({ profile, compact = false }: { profile: StudentProfile; compact?: boolean }) {
  const date = todayKey();
  const [pack, setPack] = useState<DailyChallengeData | null>(null);
  const [packError, setPackError] = useState<string | null>(null);

  // The bank is server-side only, so the day's questions come from the API route.
  // By value, not by identity: the profile object is re-read on every repo change, so depending on
  // the array itself would re-fetch the day's questions after each answer the student records.
  const subjects = profile.subjects.join(",");
  useEffect(() => {
    let alive = true;
    const params = new URLSearchParams({ class: String(profile.classId ?? ""), subjects, date });
    fetch(`/api/daily-challenge?${params}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Could not load today's questions."))))
      .then((d: DailyChallengeData) => { if (alive) setPack(d); })
      .catch((e: Error) => { if (alive) setPackError(e.message); });
    return () => { alive = false; };
  }, [profile.classId, subjects, date]);

  const { data, loading, error, reload } = useRepoQuery(async (repo) => {
    const attempts = await repo.attempts.list({ kind: "quiz" });
    const attempt = attempts.find((a) => a.quizId === challengeQuizId(date)) ?? null;
    const answers = attempt ? await repo.attempts.answers(attempt.id) : [];
    return { attempt, answers };
  }, [profile.id, date]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || (!pack && !packError)) return <Skeleton className={compact ? "h-40" : "h-72"} />;
  if (packError) {
    return (
      <Card title="Question of the day">
        <ErrorState message={packError} onRetry={() => location.reload()} />
      </Card>
    );
  }

  return (
    <Runner
      key={date}
      date={date}
      pack={pack!}
      attempt={data?.attempt ?? null}
      answers={data?.answers ?? []}
      compact={compact}
      onChange={reload}
    />
  );
}

function Runner({ date, pack, attempt, answers, compact, onChange }: {
  date: string;
  pack: DailyChallengeData;
  attempt: Attempt | null;
  answers: AttemptAnswer[];
  compact: boolean;
  onChange: () => void;
}) {
  const questions = pack.questions;
  const byQuestion = useMemo(() => new Map(answers.map((a) => [a.questionId, a])), [answers]);
  const finished = !!attempt?.finishedAt;

  const firstUnanswered = questions.findIndex((q) => !byQuestion.has(q.id));
  const [index, setIndex] = useState(() => (firstUnanswered < 0 ? Math.max(0, questions.length - 1) : firstUnanswered));
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);

  const phase: Phase = finished ? "done" : attempt ? "playing" : "intro";
  const question = questions[index];
  const recorded = question ? byQuestion.get(question.id) : undefined;

  useEffect(() => { setRevealed(false); }, [index]);

  const answeredCount = questions.filter((q) => byQuestion.has(q.id)).length;
  const graded = answers.filter((a) => typeof a.isCorrect === "boolean");
  const correct = graded.filter((a) => a.isCorrect).length;
  const confident = answers.filter((a) => a.selectedOptionId === SELF_CONFIDENT).length;

  const guard = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setSaveError(null);
    try { await fn(); onChange(); }
    catch (e) { setSaveError(e instanceof Error ? e.message : "Could not save your answer."); }
    finally { setBusy(false); }
  }, [onChange]);

  const start = () => guard(() => getRepo().attempts.start({ kind: "quiz", quizId: challengeQuizId(date), paperKey: undefined }));

  const record = (q: ChallengeQuestion, selectedOptionId: string) => {
    if (!attempt) return;
    const isCorrect = isAutoMarked(q) && !isSelfRating(selectedOptionId) ? selectedOptionId === q.answerId : undefined;
    return guard(() => getRepo().attempts.answer(attempt.id, { questionId: q.id, selectedOptionId, isCorrect }));
  };

  const finish = () => {
    if (!attempt) return;
    const startedAt = new Date(attempt.startedAt).getTime();
    const durationSec = Math.max(0, Math.round((Date.now() - startedAt) / 1000));
    return guard(() => getRepo().attempts.finish(attempt.id, { durationSec, score: correct, maxScore: graded.length }));
  };

  if (questions.length === 0) {
    return (
      <Card title="Question of the day">
        <EmptyState icon={<CircleHelp size={22} />} title="No questions yet" body={pack.note ?? "The question bank does not cover your class yet."} />
      </Card>
    );
  }

  // ---- compact form, for the dashboard ----
  if (compact) {
    return (
      <Card title="Question of the day" action={<Sparkles size={18} className="text-[#2f855a]" />}>
        {phase === "done" ? (
          <div className="space-y-3">
            <p className="text-sm text-gray-700">
              Today&rsquo;s challenge is done — <strong className="text-gray-900">{answeredCount} question{answeredCount === 1 ? "" : "s"}</strong>
              {graded.length > 0 && <> · {correct}/{graded.length} marked right</>}
              {confident > 0 && <> · {confident} you could answer</>}.
            </p>
            <Link href="/student/challenge" className="inline-flex items-center gap-1 text-sm font-medium text-[#2f855a] hover:underline">
              Review today&rsquo;s questions <ArrowRight size={14} />
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-gray-700">
              {phase === "playing"
                ? `You are ${answeredCount} of ${questions.length} through today's questions.`
                : `${questions.length} real board question${questions.length === 1 ? "" : "s"} from your subjects, picked for today.`}
            </p>
            <Link href="/student/challenge" className="inline-flex items-center gap-2 rounded-lg bg-[#2f855a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#276749]">
              {phase === "playing" ? "Continue" : "Start today's challenge"} <ArrowRight size={15} />
            </Link>
          </div>
        )}
      </Card>
    );
  }

  // ---- full page ----
  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Today&rsquo;s questions</h2>
            <p className="mt-0.5 text-xs text-gray-500">
              {new Date(`${date}T00:00:00`).toLocaleDateString("en-PK", { weekday: "long", day: "numeric", month: "long" })}
              {pack.subjects.length > 0 && ` · ${pack.subjects.length} subject${pack.subjects.length === 1 ? "" : "s"}`}
            </p>
          </div>
          <p className="text-sm font-medium text-gray-600">{answeredCount} / {questions.length} answered</p>
        </div>
        <div className="mt-3 flex gap-1.5" aria-hidden>
          {questions.map((q, i) => (
            <span key={q.id} className={`h-1.5 flex-1 rounded-full ${byQuestion.has(q.id) ? "bg-[#2f855a]" : i === index && phase === "playing" ? "bg-[#8CC9A6]" : "bg-gray-200"}`} />
          ))}
        </div>
        {pack.note && <p className="mt-3 text-xs text-gray-500">{pack.note}</p>}
      </Card>

      {phase === "intro" && (
        <Card>
          <div className="py-4 text-center">
            <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#E8F3EA] text-[#2f855a]"><Sparkles size={22} /></span>
            <h3 className="text-lg font-bold text-gray-900">{questions.length} question{questions.length === 1 ? "" : "s"} for today</h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-gray-600">
              These are questions that have actually appeared in Punjab board papers. Attempt each one, then say whether you could
              answer it. Takes a few minutes.
            </p>
            <button type="button" onClick={start} disabled={busy} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#2f855a] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#276749] disabled:opacity-60">
              {busy ? "Starting…" : "Start"} <ArrowRight size={15} />
            </button>
          </div>
        </Card>
      )}

      {phase === "playing" && question && (
        <QuestionCard
          question={question}
          number={index + 1}
          total={questions.length}
          recorded={recorded}
          revealed={revealed}
          busy={busy}
          onReveal={() => setRevealed(true)}
          onAnswer={(choice) => record(question, choice)}
          onNext={() => (index + 1 < questions.length ? setIndex(index + 1) : finish())}
          onBack={index > 0 ? () => setIndex(index - 1) : undefined}
          isLast={index + 1 === questions.length}
        />
      )}

      {phase === "done" && (
        <>
          <Card>
            <div className="text-center">
              <span className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-[#E8F3EA] text-[#2f855a]"><Check size={20} /></span>
              <h3 className="text-lg font-bold text-gray-900">Done for today</h3>
              <p className="mt-1 text-sm text-gray-600">
                {graded.length > 0 && <><strong className="text-gray-900">{correct} of {graded.length}</strong> marked right. </>}
                {confident > 0 && <>You said you could answer <strong className="text-gray-900">{confident}</strong> of the {answers.filter((a) => isSelfRating(a.selectedOptionId)).length} self-marked question{answers.filter((a) => isSelfRating(a.selectedOptionId)).length === 1 ? "" : "s"}. </>}
                Come back tomorrow for the next set.
              </p>
              {confident < answers.filter((a) => isSelfRating(a.selectedOptionId)).length && (
                <div className="mx-auto mt-3 max-w-md"><Nudge>The ones you marked &ldquo;needs revision&rdquo; are worth a look in the papers below.</Nudge></div>
              )}
            </div>
          </Card>
          <Card title="Your answers">
            <ul className="divide-y divide-gray-100">
              {questions.map((q, i) => {
                const a = byQuestion.get(q.id);
                return (
                  <li key={q.id} className="py-3 first:pt-0 last:pb-0">
                    <Review question={q} number={i + 1} answer={a} />
                  </li>
                );
              })}
            </ul>
          </Card>
        </>
      )}

      {saveError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{saveError}</p>}
    </div>
  );
}

function Evidence({ question }: { question: ChallengeQuestion }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
      <span className="rounded-full bg-gray-100 px-2 py-0.5 font-medium text-gray-700">{question.subjectName}</span>
      {question.chapterName && <span>{question.chapterName}</span>}
      {question.marks !== undefined && <span>{question.marks} mark{question.marks === 1 ? "" : "s"}</span>}
      <span>{question.evidence}</span>
      {question.paperPath && (
        <Link href={question.paperPath} className="inline-flex items-center gap-1 text-[#2f855a] hover:underline">
          See a paper it appeared in <ExternalLink size={12} />
        </Link>
      )}
    </div>
  );
}

function QuestionCard({ question, number, total, recorded, revealed, busy, onReveal, onAnswer, onNext, onBack, isLast }: {
  question: ChallengeQuestion;
  number: number;
  total: number;
  recorded?: AttemptAnswer;
  revealed: boolean;
  busy: boolean;
  onReveal: () => void;
  onAnswer: (choice: string) => void;
  onNext: () => void;
  onBack?: () => void;
  isLast: boolean;
}) {
  const auto = isAutoMarked(question);
  const answered = !!recorded;
  const chosen = recorded?.selectedOptionId;

  return (
    <Card>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Question {number} of {total}</p>
      <p className="mt-2 whitespace-pre-line text-[15px] font-medium leading-relaxed text-gray-900">{question.text}</p>
      {question.textUrdu && <p dir="rtl" lang="ur" className="mt-2 whitespace-pre-line text-[15px] leading-loose text-gray-700">{question.textUrdu}</p>}
      <Evidence question={question} />

      {auto ? (
        <ul className="mt-4 space-y-2">
          {question.options!.map((o) => {
            const picked = chosen === o.id;
            const isAnswer = question.answerId === o.id;
            const show = answered;
            const tone = !show
              ? "border-gray-200 bg-white hover:border-[#8CC9A6]"
              : isAnswer
                ? "border-emerald-400 bg-emerald-50"
                : picked
                  ? "border-red-300 bg-red-50"
                  : "border-gray-200 bg-white opacity-70";
            return (
              <li key={o.id}>
                <button
                  type="button"
                  aria-pressed={picked}
                  disabled={busy || answered}
                  onClick={() => onAnswer(o.id)}
                  className={`flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition ${tone} disabled:cursor-default`}
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[11px] font-bold uppercase text-gray-500">{o.id}</span>
                  <span className="flex-1 text-gray-800">{o.text}</span>
                  {/* The tick and cross carry the result in colour and shape; this says it in words. */}
                  {show && isAnswer && <span className="sr-only">Correct answer</span>}
                  {show && picked && !isAnswer && <span className="sr-only">Your answer, incorrect</span>}
                  {show && isAnswer && <Check size={16} aria-hidden className="mt-0.5 shrink-0 text-emerald-600" />}
                  {show && picked && !isAnswer && <X size={16} aria-hidden className="mt-0.5 shrink-0 text-red-500" />}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mt-4">
          {!revealed && !answered ? (
            <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-4 text-center">
              <p className="text-sm text-gray-600">Attempt this on paper, then check yourself.</p>
              <button type="button" onClick={onReveal} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50">
                <BookOpen size={15} /> I have attempted it
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-medium text-gray-700">Could you answer it?</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy || answered} onClick={() => onAnswer(SELF_CONFIDENT)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition disabled:cursor-default ${chosen === SELF_CONFIDENT ? "border-emerald-400 bg-emerald-50 text-emerald-800" : "border-gray-200 bg-white text-gray-700 hover:border-emerald-300"}`}>
                  <ThumbsUp size={15} /> Yes, I could
                </button>
                <button type="button" disabled={busy || answered} onClick={() => onAnswer(SELF_UNSURE)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition disabled:cursor-default ${chosen === SELF_UNSURE ? "border-amber-400 bg-amber-50 text-amber-800" : "border-gray-200 bg-white text-gray-700 hover:border-amber-300"}`}>
                  <ThumbsDown size={15} /> Needs revision
                </button>
              </div>
              <p className="text-xs text-gray-500">
                This question has no published answer key in our bank, so nothing is marked for you — your own rating is recorded as a self-rating.
              </p>
            </div>
          )}
        </div>
      )}

      {answered && question.answerSource && (
        <p className="mt-3 text-xs text-gray-500">Answer key from {question.answerSource}.</p>
      )}

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-gray-100 pt-4">
        {onBack ? (
          <button type="button" onClick={onBack} className="text-sm font-medium text-gray-500 hover:text-gray-800">Back</button>
        ) : <span />}
        <button type="button" disabled={!answered || busy} onClick={onNext} className="inline-flex items-center gap-2 rounded-lg bg-[#2f855a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#276749] disabled:opacity-50">
          {isLast ? "Finish" : "Next question"} <ArrowRight size={15} />
        </button>
      </div>
    </Card>
  );
}

function Review({ question, number, answer }: { question: ChallengeQuestion; number: number; answer?: AttemptAnswer }) {
  const self = isSelfRating(answer?.selectedOptionId);
  const mark = answer === undefined
    ? { label: "Not answered", className: "bg-gray-100 text-gray-600", icon: <CircleHelp size={13} /> }
    : self
      ? answer.selectedOptionId === SELF_CONFIDENT
        ? { label: "Could answer", className: "bg-emerald-50 text-emerald-700", icon: <ThumbsUp size={13} /> }
        : { label: "Needs revision", className: "bg-amber-50 text-amber-800", icon: <RotateCcw size={13} /> }
      : answer.isCorrect
        ? { label: "Correct", className: "bg-emerald-50 text-emerald-700", icon: <Check size={13} /> }
        : { label: "Incorrect", className: "bg-red-50 text-red-700", icon: <X size={13} /> };

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <p className="flex-1 text-sm text-gray-800"><span className="font-semibold text-gray-400">{number}.</span> {question.text}</p>
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${mark.className}`}>{mark.icon} {mark.label}</span>
      </div>
      <Evidence question={question} />
    </div>
  );
}
