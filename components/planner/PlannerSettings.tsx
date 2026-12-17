"use client";

// Plan settings: the numbers the scheduler works from. Class, board and subjects stay in the
// student profile — this page only changes how the plan uses them.
import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Save, Trash2 } from "lucide-react";
import { getRepo } from "@/lib/data";
import { getBoard, getSubject, CLASSES } from "@/lib/papers/taxonomy";
import { PLAN_DEFAULTS, fmtDay, fmtMinutes, planWindow, plural, settingsOf, todayKey } from "@/lib/planner";
import { Card } from "@/components/student/ui";
import { Btn, DayPicker, Dialog, fieldClass, rebuildMessage } from "./parts";
import type { PlannerViewProps } from "./types";

export default function PlannerSettings({ data, actions, profile, run, busy, notify }: PlannerViewProps) {
  const current = settingsOf(data.plan);
  const [examDate, setExamDate] = useState(data.plan.examDate);
  const [dailyMinutes, setDailyMinutes] = useState<number>(current.dailyMinutes);
  const [topicMinutes, setTopicMinutes] = useState<number>(current.defaultTopicMinutes);
  const [buffer, setBuffer] = useState<number>(current.revisionBufferDays);
  const [offDays, setOffDays] = useState<number[]>(current.offDays);
  const [intervals, setIntervals] = useState(current.revisionIntervals.join(", "));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cls = CLASSES.find((c) => c.id === data.plan.classId);
  const board = profile.board ? getBoard(profile.board) : undefined;
  const win = planWindow(data.plan, todayKey());

  const save = () => {
    setError(null);
    if (!examDate) return setError("The plan needs the date of your first paper.");
    const parsedIntervals = intervals.split(/[,\s]+/).map(Number).filter((n) => Number.isFinite(n) && n > 0 && n < 200);
    run(async () => {
      const saved = await actions.savePlan({
        examDate,
        // The notice above promises that saving brings the plan in line with the profile, so the
        // class and subjects travel with the numbers.
        classId: profile.classId ?? data.plan.classId,
        subjects: [...profile.subjects],
        dailyMinutes: Math.max(30, Math.min(900, Math.round(dailyMinutes) || PLAN_DEFAULTS.dailyMinutes)),
        defaultTopicMinutes: Math.max(10, Math.min(180, Math.round(topicMinutes) || PLAN_DEFAULTS.defaultTopicMinutes)),
        revisionBufferDays: Math.max(0, Math.min(90, Math.round(buffer))),
        offDays,
        revisionIntervals: parsedIntervals.length ? parsedIntervals : [...PLAN_DEFAULTS.revisionIntervals],
      });
      // The dashboard countdown reads the profile, so keep the two dates in step.
      if (profile.examDate !== examDate) await getRepo().profile.save({ examDate });
      // Rebuild against what was just written: `data.plan` is the render snapshot, and still
      // holds the old target, buffer and off days.
      notify(rebuildMessage(await actions.rebuild({ plan: saved }), "Plan saved and rebuilt"));
    });
  };

  return (
    <div className="space-y-5">
      <Card title="This plan">
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-xs font-medium text-gray-500">Class</dt><dd className="font-semibold text-gray-900">{cls ? `${cls.label} · ${cls.title}` : data.plan.classId}</dd></div>
          <div><dt className="text-xs font-medium text-gray-500">Board</dt><dd className="font-semibold text-gray-900">{board ? board.short : "All Punjab boards"}</dd></div>
          <div><dt className="text-xs font-medium text-gray-500">Subjects</dt><dd className="font-semibold text-gray-900">{data.plan.subjects.length}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-gray-500">
          {data.plan.subjects.map((s) => getSubject(data.plan.classId, s)?.name ?? s).join(", ") || "No subjects yet."}{" "}
          Change your class, board or subjects in <Link href="/student/settings" className="font-medium text-[#2f855a] hover:underline">student settings</Link>, then save here to rebuild.
        </p>
        {(data.plan.subjects.join() !== profile.subjects.join()
          || (profile.classId && profile.classId !== data.plan.classId)) && (
          <p className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden />
            <span>
              Your profile has changed since this plan was made. Saving below copies your class and
              subjects into the plan; chapters you have already added keep their own subject.
            </span>
          </p>
        )}
      </Card>

      <Card title="Schedule">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Date of your first paper</span>
            <input type="date" className={fieldClass} value={examDate} onChange={(e) => setExamDate(e.target.value)} />
            <span className="mt-1 block text-xs text-gray-500">{win ? `${plural(win.daysToExam, "day")} away · revision from ${fmtDay(win.revisionStart)}` : "This date is in the past, so nothing is being scheduled."}</span>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Daily study target (minutes)</span>
            <input type="number" min={30} max={900} step={15} className={fieldClass} value={dailyMinutes} onChange={(e) => setDailyMinutes(Number(e.target.value))} />
            <span className="mt-1 block text-xs text-gray-500">{fmtMinutes(dailyMinutes || 0)} a day. Your dashboard&rsquo;s {plural(profile.dailyTarget, "paper")} a day is a separate target.</span>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Days kept free for final revision</span>
            <input type="number" min={0} max={90} className={fieldClass} value={buffer} onChange={(e) => setBuffer(Number(e.target.value))} />
            <span className="mt-1 block text-xs text-gray-500">No new topics are scheduled in the last {plural(buffer, "day")}.</span>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Default time per topic (minutes)</span>
            <input type="number" min={10} max={180} step={5} className={fieldClass} value={topicMinutes} onChange={(e) => setTopicMinutes(Number(e.target.value))} />
            <span className="mt-1 block text-xs text-gray-500">Used for new topics; existing topics keep their own estimates.</span>
          </label>
        </div>

        {profile.examDate && profile.examDate !== examDate && (
          <p className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden />
            <span>
              Your profile says your first paper is on {fmtDay(profile.examDate)}.{" "}
              <button type="button" onClick={() => setExamDate(profile.examDate as string)} className="font-semibold underline">
                Use that date
              </button>
              , or save to move the profile to {examDate ? fmtDay(examDate) : "the date above"}.
            </span>
          </p>
        )}

        <div className="mt-4">
          <span className="mb-1.5 block text-sm font-medium text-gray-700">Weekly off days</span>
          <DayPicker value={offDays} onChange={setOffDays} />
        </div>

        <label className="mt-4 block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Revision spacing (days after a topic is done)</span>
          <input className={fieldClass} value={intervals} onChange={(e) => setIntervals(e.target.value)} placeholder="1, 3, 7, 16" />
          <span className="mt-1 block text-xs text-gray-500">Applies to topics completed from now on. Revisions already queued keep their dates.</span>
        </label>

        {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Btn onClick={() => {
            setExamDate(data.plan.examDate); setDailyMinutes(current.dailyMinutes); setTopicMinutes(current.defaultTopicMinutes);
            setBuffer(current.revisionBufferDays); setOffDays(current.offDays); setIntervals(current.revisionIntervals.join(", "));
            notify("Changes discarded.");
          }}>Reset</Btn>
          <Btn tone="primary" onClick={save} disabled={busy}><Save size={16} /> Save and rebuild</Btn>
        </div>
      </Card>

      <Card title="Your data">
        <p className="text-sm text-gray-600">
          The plan, its chapters, topics, schedule and study log are stored on this device with the rest of your student data.
          Back them up from <Link href="/student/settings" className="font-medium text-[#2f855a] hover:underline">student settings</Link> — the export includes everything in the planner.
        </p>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-4">
          <div><dt className="text-xs font-medium text-gray-500">Chapters</dt><dd className="text-lg font-bold text-gray-900">{data.chapters.length}</dd></div>
          <div><dt className="text-xs font-medium text-gray-500">Topics</dt><dd className="text-lg font-bold text-gray-900">{data.topics.length}</dd></div>
          <div><dt className="text-xs font-medium text-gray-500">Scheduled tasks</dt><dd className="text-lg font-bold text-gray-900">{data.tasks.length}</dd></div>
          <div><dt className="text-xs font-medium text-gray-500">Study sessions</dt><dd className="text-lg font-bold text-gray-900">{data.sessions.length}</dd></div>
        </dl>
        <div className="mt-4">
          <Btn tone="danger" onClick={() => setConfirmDelete(true)}><Trash2 size={16} /> Delete this plan</Btn>
        </div>
      </Card>

      {confirmDelete && (
        <Dialog
          title="Delete this plan?"
          description="Its chapters, topics, schedule and logged study time go with it. Your papers, bookmarks and profile are untouched."
          onClose={() => setConfirmDelete(false)}
          footer={
            <>
              <Btn onClick={() => setConfirmDelete(false)}>Keep the plan</Btn>
              <Btn tone="danger" disabled={busy} onClick={() => {
                run(() => getRepo().plans.remove(data.plan.id), "Plan deleted.");
                setConfirmDelete(false);
              }}>Delete everything</Btn>
            </>
          }
        >
          <p className="text-sm text-gray-600">
            {plural(data.chapters.length, "chapter")}, {plural(data.topics.length, "topic")}, {plural(data.tasks.length, "scheduled task")} and{" "}
            {plural(data.sessions.length, "study session")} will be removed. Export a backup first if you want to keep them.
          </p>
        </Dialog>
      )}
    </div>
  );
}
