"use client";

// Entry point for the engagement system. One hook loads every record the student has, builds the
// summary (summary.ts), evaluates the badge catalogue (badges.ts) and records any badge that has
// just been earned, so the rest of the UI only ever reads numbers.
import { useEffect, useMemo, useRef, useState } from "react";
import { getRepo, useRepoQuery, type StudentProfile } from "@/lib/data";
import { scopeOf, type IndexRow } from "@/lib/data/metrics";
import { loadIndex } from "@/lib/papers/search";
import type { AttemptAnswer } from "@/lib/data/types";
import { evaluateBadges, unrecordedBadgeIds, type BadgeState } from "./badges";
import { buildSummary, type EngagementSummary } from "./summary";

export * from "./activity";
export * from "./badges";
export * from "./challenge";
export * from "./goals";
export * from "./revision";
export * from "./summary";

export interface EngagementState {
  summary: EngagementSummary | undefined;
  badges: BadgeState[];
  /** Badges earned on this visit, for the quiet notice on the dashboard. */
  newlyEarned: BadgeState[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

/**
 * Everything the engagement UI needs for one student.
 *
 * Earned badges are written back once, in an effect, and only for ids that are not already
 * recorded — the repository ignores duplicates, so a re-render cannot inflate anything.
 */
export function useEngagement(profile: StudentProfile): EngagementState {
  const { data, loading, error, reload } = useRepoQuery(async (repo) => {
    const [views, completions, bookmarks, notes, attempts, revisions, awards, index] = await Promise.all([
      repo.views.list(),
      repo.completions.list(),
      repo.bookmarks.list(),
      repo.notes.list(),
      repo.attempts.list({ kind: "quiz" }),
      repo.revisions.list(),
      repo.awards.list(),
      loadIndex() as Promise<IndexRow[]>,
    ]);
    const answersByAttempt = new Map<string, AttemptAnswer[]>();
    for (const a of attempts) answersByAttempt.set(a.id, await repo.attempts.answers(a.id));
    return { views, completions, bookmarks, notes, attempts, answersByAttempt, revisions, awards, index };
  }, [profile.id]);

  const summary = useMemo(() => {
    if (!data) return undefined;
    return buildSummary({
      profile,
      views: data.views,
      completions: data.completions,
      bookmarks: data.bookmarks,
      notes: data.notes,
      attempts: data.attempts,
      answersByAttempt: data.answersByAttempt,
      revisions: data.revisions,
      awards: data.awards,
      scope: scopeOf(data.index, profile),
    });
  }, [data, profile]);

  const badges = useMemo(() => (summary ? evaluateBadges(summary) : []), [summary]);

  // Record badges that have just been earned, and keep what was recorded as "new on this visit".
  //
  // The repository is the authority on novelty: grant() ignores ids it already holds and resolves
  // to the awards it actually created, so whatever comes back was earned now. That is also why the
  // list is built from the result rather than from `isNew` — once the write lands, the next read
  // shows the badge as held, but the notice should stay up until the student dismisses it.
  const granting = useRef(false);
  const [newlyEarned, setNewlyEarned] = useState<BadgeState[]>([]);
  useEffect(() => {
    const fresh = unrecordedBadgeIds(badges);
    if (fresh.length === 0 || granting.current) return;
    granting.current = true;
    getRepo()
      .awards.grant(fresh)
      .then((created) => {
        if (created.length === 0) return;
        const byId = new Map(badges.map((b) => [b.badge.id, b]));
        const earned = created.map((a) => byId.get(a.badgeId)).filter((b): b is BadgeState => !!b);
        setNewlyEarned((prev) => [...prev, ...earned.filter((b) => !prev.some((p) => p.badge.id === b.badge.id))]);
      })
      .catch(() => { /* storage full or blocked: progress still shows, it just is not stored yet */ })
      .finally(() => { granting.current = false; });
  }, [badges]);

  return { summary, badges, newlyEarned, loading, error, reload };
}
