"use client";

// Revision reminders.
//
// Papers the student has already completed come back on an expanding schedule (3, 10, 30, then 90
// days). Nothing is invented: a paper only appears here because the student completed it, and the
// clock re-bases whenever they genuinely touch it again. Each reminder can be marked revised or
// pushed back, so the list stays theirs rather than nagging.
import { useState } from "react";
import Link from "next/link";
import { CalendarClock, Check, Clock, Snowflake } from "lucide-react";
import { getRepo, type StudentProfile } from "@/lib/data";
import { SNOOZE_DAYS, addDays, todayKey, type EngagementSummary } from "@/lib/engagement";
import { getSubject } from "@/lib/papers/taxonomy";
import { Card, EmptyState, PaperLink } from "../ui";
import { Nudge } from "./ui";

export default function RevisionReminders({ summary, limit = 5, showCold = true }: { summary: EngagementSummary; limit?: number; showCold?: boolean }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const due = summary.due.slice(0, limit);
  const profile: StudentProfile = summary.profile;
  const remindersOn = profile.revisionReminders !== false;

  const act = async (paperKey: string, fn: () => Promise<unknown>) => {
    setBusy(paperKey);
    setError(null);
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : "Could not save."); } finally { setBusy(null); }
  };

  const subjectName = (slug: string) => (profile.classId && getSubject(profile.classId, slug)?.name) || slug;

  if (!remindersOn) {
    return (
      <Card title="Revision reminders" action={<CalendarClock size={18} className="text-gray-300" />}>
        <EmptyState icon={<CalendarClock size={22} />} title="Reminders are off" body="Turn them back on in settings to be reminded when a completed paper is due for revision." cta={{ href: "/student/settings", label: "Open settings" }} />
      </Card>
    );
  }

  return (
    <Card title="Due for revision" action={<CalendarClock size={18} className="text-[#2f855a]" />}>
      {summary.completed === 0 ? (
        <EmptyState
          icon={<CalendarClock size={22} />}
          title="Nothing to revise yet"
          body="Once you mark a paper as completed, it comes back here after 3 days, then 10, then 30 — the spacing that makes things stick."
        />
      ) : due.length === 0 ? (
        <div className="space-y-3">
          <EmptyState icon={<Check size={22} />} title="All caught up" body="No completed paper is due for revision today." />
          {summary.due.length === 0 && summary.completed > 0 && <Nudge>Next reminders appear as your completed papers come round again.</Nudge>}
        </div>
      ) : (
        <>
          <ul className="divide-y divide-gray-100">
            {due.map((d) => (
              <li key={d.paperKey} className="py-3 first:pt-0 last:pb-0">
                <PaperLink
                  paperKey={d.paperKey}
                  meta={`Revision ${d.round} · ${d.overdueDays === 0 ? "due today" : `due ${d.overdueDays} day${d.overdueDays === 1 ? "" : "s"} ago`}${d.revisedTimes > 0 ? ` · revised ${d.revisedTimes}×` : ""}`}
                />
                <div className="mt-2 flex flex-wrap gap-2 pl-[52px]">
                  <button
                    type="button"
                    disabled={busy === d.paperKey}
                    onClick={() => act(d.paperKey, () => getRepo().revisions.markRevised(d.paperKey))}
                    className="inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:border-emerald-300 disabled:opacity-60"
                  >
                    <Check size={13} /> I revised this
                  </button>
                  <button
                    type="button"
                    disabled={busy === d.paperKey}
                    onClick={() => act(d.paperKey, () => getRepo().revisions.snooze(d.paperKey, addDays(todayKey(summary.now), SNOOZE_DAYS)))}
                    className="inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:border-gray-400 disabled:opacity-60"
                  >
                    <Clock size={13} /> Later
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {summary.due.length > due.length && (
            <p className="mt-3 text-xs text-gray-500">{summary.due.length - due.length} more waiting. <Link href="/student/progress?tab=revision" className="font-medium text-[#2f855a] hover:underline">See all</Link></p>
          )}
        </>
      )}

      {showCold && summary.cold.length > 0 && (
        <div className="mt-4 border-t border-gray-100 pt-4">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-400"><Snowflake size={13} /> Quiet subjects</p>
          <ul className="space-y-1.5">
            {summary.cold.slice(0, 3).map((c) => (
              <li key={c.subject} className="flex items-center justify-between gap-3 text-xs">
                <Link href={`/past-papers/${profile.classId}/${c.subject}`} className="font-medium text-gray-700 hover:text-[#2f855a]">{subjectName(c.subject)}</Link>
                <span className="text-gray-500">{c.quietFor === null ? "not opened yet" : `${c.quietFor} days ago`} · {c.remaining} left</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
    </Card>
  );
}
