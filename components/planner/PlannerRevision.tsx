"use client";

// Revision: the spaced repetition queue plus the final sweep before the paper.
import { CalendarClock, CheckCircle2, Clock, Repeat, Settings2 } from "lucide-react";
import type { StudyTask } from "@/lib/data";
import { diffDays, fmtDay, fmtMinutes, planWindow, plural, settingsOf, todayKey } from "@/lib/planner";
import { Card, EmptyState } from "@/components/student/ui";
import { Btn, ReminderRow, StatTile, TaskRow } from "./parts";
import type { PlannerViewProps } from "./types";
import { useSubjectName } from "./useSubjectName";

export default function PlannerRevision({ data, actions, profile, run, busy, go }: PlannerViewProps) {
  const subjectName = useSubjectName(profile.classId);
  const settings = settingsOf(data.plan);
  const win = planWindow(data.plan, todayKey());
  const all = data.tasks.filter((t) => t.kind === "revision");
  const pending = all.filter((t) => !t.done && !t.skipped);
  const doneCount = all.filter((t) => t.done).length;
  const doneTopics = data.topics.filter((t) => t.status === "done").length;

  const buckets: { key: string; title: string; tone: string; rows: StudyTask[] }[] = [
    { key: "overdue", title: "Overdue", tone: "border-red-200", rows: pending.filter((t) => diffDays(t.date, todayKey()) > 0) },
    { key: "today", title: "Due today", tone: "border-amber-200", rows: pending.filter((t) => t.date === todayKey()) },
    { key: "week", title: "Next 7 days", tone: "", rows: pending.filter((t) => diffDays(todayKey(), t.date) > 0 && diffDays(todayKey(), t.date) <= 7) },
    { key: "later", title: "Later", tone: "", rows: pending.filter((t) => diffDays(todayKey(), t.date) > 7) },
  ];

  const chapterName = (id?: string) => data.chapters.find((c) => c.id === id)?.name;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile icon={<Clock size={18} />} label="Due now" value={buckets[0].rows.length + buckets[1].rows.length} hint="overdue and today" tone={buckets[0].rows.length ? "red" : "gray"} />
        <StatTile icon={<Repeat size={18} />} label="Next 7 days" value={buckets[2].rows.length} hint="scheduled revisions" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Completed" value={doneCount} hint="revision sessions done" tone="emerald" />
        <StatTile icon={<CalendarClock size={18} />} label="Final revision" value={win ? win.revisionDays.length : "—"} hint={win ? `from ${fmtDay(win.revisionStart)}` : "set an exam date"} tone="amber" />
      </div>

      <Card title="How your revision is built">
        <div className="space-y-2">
          <ReminderRow reminder={{ id: "spaced", kind: "revision", level: "info", title: "Spaced repetition", detail: `Finish a topic and it comes back after ${settings.revisionIntervals.join(", ")} days — the spacing that keeps it in memory.` }} />
          <ReminderRow reminder={{
            id: "sweep", kind: "exam", level: "info", title: "Final revision window",
            detail: win ? `The last ${plural(win.revisionDays.length, "day")} before the paper are kept for a chapter-by-chapter sweep, with no new topics.` : "Set an exam date and the last days before it are reserved for revision.",
          }} />
          <ReminderRow reminder={{
            id: "coverage", kind: "syllabus", level: doneTopics ? "ok" : "warn", title: "Coverage",
            detail: `${plural(doneTopics, "completed topic")} in the cycle. A topic you have not studied yet is not revised — revision follows completion.`,
          }} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Btn onClick={() => go("settings")}><Settings2 size={16} /> Change the spacing</Btn>
          <Btn onClick={() => go("syllabus")}>Open the syllabus</Btn>
        </div>
      </Card>

      {buckets.filter((b) => b.rows.length).map((b) => (
        <Card key={b.key} className={b.tone} title={b.title} action={<span className="text-xs font-semibold text-gray-500">{b.rows.length}</span>}>
          <ul className="space-y-2">
            {b.rows.slice(0, 40).map((t) => (
              <li key={t.id}>
                <TaskRow
                  task={t}
                  subjectName={subjectName(t.subject)}
                  chapterName={chapterName(t.chapterId)}
                  showDate={fmtDay(t.date)}
                  onToggle={() => run(() => actions.toggleTask(t), t.done ? "Marked as not done." : `Revised — ${fmtMinutes(t.minutes ?? 0)} logged.`)}
                  busy={busy}
                />
              </li>
            ))}
          </ul>
          {b.rows.length > 40 && <p className="mt-2 text-xs text-gray-500">+ {b.rows.length - 40} more</p>}
        </Card>
      ))}

      {pending.length === 0 && (
        <Card>
          <EmptyState
            icon={<Repeat size={22} />}
            title="No revisions queued"
            body={doneTopics
              ? "Revisions appear as you complete topics, and the final sweep is added when you rebuild the plan."
              : "Complete your first topic and the spaced revision schedule starts on its own."}
            cta={{ href: "/student/planner", label: "Go to today's plan" }}
          />
        </Card>
      )}
    </div>
  );
}
