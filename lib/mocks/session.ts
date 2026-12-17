"use client";

// The exam a student is sitting right now, kept in localStorage so a refresh, a dropped
// connection or a closed tab does not destroy an attempt in progress. The countdown is stored
// as an absolute end time, so time keeps running exactly as it would in an examination hall.
//
// Finished attempts are not kept here: they go to the student repository (lib/data) as an
// Attempt plus one AttemptAnswer per question, which is what the history pages read.
import type { MockTest } from "./types";
import type { AnswerMap } from "./scoring";

const KEY = "ptp.mock.session";
const VERSION = 1;

export interface ExamSession {
  version: number;
  /** Attempt row id in the student repository, so a resumed exam finishes the same attempt. */
  attemptId: string;
  test: MockTest;
  answers: AnswerMap;
  /** Question ids the student flagged to come back to. */
  marked: string[];
  startedAt: string;
  /** Epoch milliseconds when the paper must be handed in. */
  endsAt: number;
}

export function saveSession(s: ExamSession): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // A full or blocked storage must not interrupt a running exam; the attempt still
    // finishes from memory, it just cannot be resumed after a reload.
  }
}

export function loadSession(): ExamSession | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as ExamSession;
    if (s?.version !== VERSION || !s.test?.sections?.length || !s.attemptId) return null;
    // A corrupt clock is worse than no session: NaN compares false everywhere, so the paper
    // would run without a deadline and never submit itself.
    if (!Number.isFinite(s.endsAt) || !Number.isFinite(new Date(s.startedAt).getTime())) return null;
    if (!Array.isArray(s.marked) || typeof s.answers !== "object" || s.answers === null) return null;
    return s;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}

export const newSession = (attemptId: string, test: MockTest): ExamSession => ({
  version: VERSION,
  attemptId,
  test,
  answers: {},
  marked: [],
  startedAt: new Date().toISOString(),
  endsAt: Date.now() + test.durationSec * 1000,
});

/** Seconds left, never below zero. */
export const remainingSec = (session: Pick<ExamSession, "endsAt">, now = Date.now()) => Math.max(0, Math.round((session.endsAt - now) / 1000));

/** How long the student has been sitting the paper. */
export const elapsedSec = (session: Pick<ExamSession, "startedAt">, now = Date.now()) => Math.max(0, Math.round((now - new Date(session.startedAt).getTime()) / 1000));
