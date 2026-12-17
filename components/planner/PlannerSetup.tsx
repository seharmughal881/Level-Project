"use client";

// First run: build the plan from the profile the student already filled in. Class, board and
// subjects are not asked again — only how much time they can give it.
import { useState } from "react";
import Link from "next/link";
import { CalendarClock, GraduationCap, Wand2 } from "lucide-react";
import { getRepo, type StudentProfile } from "@/lib/data";
import { getBoard, getSubject, CLASSES } from "@/lib/papers/taxonomy";
import { Card, EmptyState } from "@/components/student/ui";
import { PLAN_DEFAULTS, buildSchedule, fmtMinutes, todayKey } from "@/lib/planner";
import { Btn, DayPicker, fieldClass } from "./parts";

export default function PlannerSetup({ profile }: { profile: StudentProfile }) {
  const [examDate, setExamDate] = useState(profile.examDate ?? "");
  const [dailyMinutes, setDailyMinutes] = useState<number>(PLAN_DEFAULTS.dailyMinutes);
  const [topicMinutes, setTopicMinutes] = useState<number>(PLAN_DEFAULTS.defaultTopicMinutes);
  const [buffer, setBuffer] = useState<number>(PLAN_DEFAULTS.revisionBufferDays);
  const [offDays, setOffDays] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const cls = CLASSES.find((c) => c.id === profile.classId);
  const board = profile.board ? getBoard(profile.board) : undefined;

  if (!profile.classId || profile.subjects.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<GraduationCap size={22} />}
          title="Finish your profile first"
          body="The planner builds its schedule from your class and the subjects you are preparing."
          cta={{ href: "/student/settings", label: "Open settings" }}
        />
      </Card>
    );
  }

  const create = async () => {
    setError(null);
    if (!examDate) return setError("Choose the date of your first paper.");
    if (examDate <= todayKey()) return setError("Pick a date in the future — the planner schedules the days up to it.");
    setSaving(true);
    try {
      const repo = getRepo();
      const plan = await repo.plans.save({
        examDate,
        classId: profile.classId!,
        subjects: profile.subjects,
        dailyMinutes: Math.max(30, Math.min(900, Math.round(dailyMinutes) || PLAN_DEFAULTS.dailyMinutes)),
        defaultTopicMinutes: Math.max(10, Math.min(180, Math.round(topicMinutes) || PLAN_DEFAULTS.defaultTopicMinutes)),
        revisionBufferDays: Math.max(0, Math.min(90, Math.round(buffer))),
        offDays,
        revisionIntervals: [...PLAN_DEFAULTS.revisionIntervals],
      });
      // Keep the dashboard countdown and the plan on the same date.
      if (profile.examDate !== examDate) await repo.profile.save({ examDate });
      // An empty syllabus still produces the revision sweep, so the calendar is never blank.
      const result = buildSchedule({ plan, chapters: [], topics: [], tasks: [] });
      if (result?.create.length) await repo.plans.saveTasks(result.create);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the plan.");
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="rounded-2xl bg-gradient-to-br from-[#2f855a] to-teal-600 p-6 text-white sm:p-8">
        <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide"><CalendarClock size={14} /> Study planner</span>
        <h1 className="mt-3 text-2xl font-bold sm:text-3xl">Plan your preparation day by day</h1>
        <p className="mt-2 max-w-xl text-sm text-emerald-50">
          Add your chapters once and the planner spreads them over the days up to your exam, keeps the last days free for revision,
          and brings finished chapters back for spaced revision so they are still fresh on the paper.
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium">
          {cls && <span className="rounded-full bg-white/15 px-3 py-1">{cls.label} · {cls.title}</span>}
          <span className="rounded-full bg-white/15 px-3 py-1">{board ? board.short : "All Punjab boards"}</span>
          <span className="rounded-full bg-white/15 px-3 py-1">{profile.subjects.length} subject{profile.subjects.length === 1 ? "" : "s"}</span>
        </div>
      </section>

      <Card title="How much time can you give it?">
        <p className="mb-4 text-xs text-gray-500">
          These are your subjects from <Link href="/student/settings" className="font-medium text-[#2f855a] hover:underline">settings</Link>:{" "}
          {profile.subjects.map((s) => getSubject(profile.classId!, s)?.name ?? s).join(", ")}.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Date of your first paper</span>
            <input type="date" className={fieldClass} value={examDate} min={todayKey()} onChange={(e) => setExamDate(e.target.value)} />
            <span className="mt-1 block text-xs text-gray-500">From your date sheet. You can change it later.</span>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Daily study target (minutes)</span>
            <input type="number" min={30} max={900} step={15} className={fieldClass} value={dailyMinutes} onChange={(e) => setDailyMinutes(Number(e.target.value))} />
            <span className="mt-1 block text-xs text-gray-500">{fmtMinutes(dailyMinutes || 0)} a day. Separate from the paper target on your dashboard.</span>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Days kept free for final revision</span>
            <input type="number" min={0} max={90} className={fieldClass} value={buffer} onChange={(e) => setBuffer(Number(e.target.value))} />
            <span className="mt-1 block text-xs text-gray-500">No new topics are scheduled in the last {buffer} day{buffer === 1 ? "" : "s"}.</span>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Time per topic (minutes)</span>
            <input type="number" min={10} max={180} step={5} className={fieldClass} value={topicMinutes} onChange={(e) => setTopicMinutes(Number(e.target.value))} />
            <span className="mt-1 block text-xs text-gray-500">The estimate given to each new topic; adjust any topic afterwards.</span>
          </label>
        </div>

        <div className="mt-4">
          <span className="mb-1.5 block text-sm font-medium text-gray-700">Weekly off days</span>
          <DayPicker value={offDays} onChange={setOffDays} />
          <span className="mt-1.5 block text-xs text-gray-500">No new topics land on these days. Revision due that day still shows.</span>
        </div>

        {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

        <div className="mt-5 flex justify-end">
          <Btn tone="primary" onClick={create} disabled={saving}><Wand2 size={16} /> {saving ? "Creating…" : "Create my plan"}</Btn>
        </div>
      </Card>
    </div>
  );
}
