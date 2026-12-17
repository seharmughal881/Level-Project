"use client";

// One day at a time: what is scheduled, what carried over, and the minutes logged against the target.
import { useState } from "react";
import { ChevronLeft, ChevronRight, Clock, Flame, ListChecks, Plus, Repeat, SkipForward, Target, Trash2 } from "lucide-react";
import type { StudyTask, StudyTopic } from "@/lib/data";
import { addDays, fmtDay, fmtLongDay, fmtMinutes, isOffDay, minutesOn, overdueTasks, percent, plural, relativeDay, settingsOf, streak, tasksFor, todayKey } from "@/lib/planner";
import { Bar, Card, EmptyState } from "@/components/student/ui";
import { Btn, Dialog, StatTile, TaskRow, fieldClass } from "./parts";
import type { PlannerViewProps } from "./types";
import { useSubjectName } from "./useSubjectName";

export default function PlannerToday({ data, actions, busy, run, profile }: PlannerViewProps) {
  const [day, setDay] = useState(todayKey());
  const [menu, setMenu] = useState<StudyTask | null>(null);
  const [logging, setLogging] = useState(false);
  const [adding, setAdding] = useState(false);
  const subjectName = useSubjectName(profile.classId);

  const settings = settingsOf(data.plan);
  const tasks = tasksFor(data.tasks, day);
  const study = tasks.filter((t) => t.kind !== "revision");
  const revision = tasks.filter((t) => t.kind === "revision");
  const minutes = minutesOn(data.sessions, day);
  const overdue = day === todayKey() ? overdueTasks(data.tasks) : [];
  const off = isOffDay(day, settings.offDays);
  const chapterName = (id?: string) => data.chapters.find((c) => c.id === id)?.name;

  const row = (t: StudyTask, showDate?: boolean) => (
    <li key={t.id}>
      <TaskRow
        task={t}
        subjectName={subjectName(t.subject)}
        chapterName={chapterName(t.chapterId)}
        showDate={showDate ? fmtDay(t.date) : undefined}
        onToggle={() => run(() => actions.toggleTask(t), t.done ? "Marked as not done." : `Done — ${fmtMinutes(t.minutes ?? 0)} logged.`)}
        busy={busy}
        onMenu={() => setMenu(t)}
      />
    </li>
  );

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <Btn onClick={() => setDay(addDays(day, -1))}><ChevronLeft size={16} /> Previous</Btn>
          <div className="flex-1 text-center">
            <p className="text-sm font-semibold text-gray-900">{fmtLongDay(day)}</p>
            <p className="text-xs text-gray-500">{relativeDay(day)}{off && " · off day"}</p>
          </div>
          <Btn onClick={() => setDay(addDays(day, 1))}>Next <ChevronRight size={16} /></Btn>
          {day !== todayKey() && <Btn onClick={() => setDay(todayKey())}>Today</Btn>}
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile icon={<Clock size={18} />} label="Studied" value={fmtMinutes(minutes)} hint={`of ${fmtMinutes(settings.dailyMinutes)} target`} tone={minutes >= settings.dailyMinutes ? "emerald" : minutes ? "amber" : "gray"} />
        <StatTile icon={<ListChecks size={18} />} label="Tasks done" value={`${tasks.filter((t) => t.done).length}/${tasks.length}`} hint={`${fmtMinutes(tasks.reduce((n, t) => n + (t.minutes ?? 0), 0))} planned`} />
        <StatTile icon={<Flame size={18} />} label="Day streak" value={streak(data.sessions)} hint="consecutive study days" tone="amber" />
      </div>

      <Card title="Daily target" action={<Target size={18} className="text-[#2f855a]" aria-hidden />}>
        <div className="flex items-end justify-between">
          <p className="text-3xl font-black text-gray-900">{fmtMinutes(minutes)}<span className="text-base font-semibold text-gray-500"> / {fmtMinutes(settings.dailyMinutes)}</span></p>
          <p className="text-xs font-medium text-gray-500">{percent(minutes, settings.dailyMinutes)}%</p>
        </div>
        <div className="mt-3"><Bar percent={percent(minutes, settings.dailyMinutes)} tone={minutes >= settings.dailyMinutes ? "emerald" : "amber"} /></div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Btn onClick={() => setLogging(true)}><Clock size={16} /> Log study time</Btn>
          <Btn onClick={() => setAdding(true)}><Plus size={16} /> Add a task to this day</Btn>
        </div>
      </Card>

      {overdue.length > 0 && (
        <Card
          title={`Carried over (${overdue.length})`}
          action={<Btn onClick={() => run(async () => { for (const t of overdue) await actions.moveTask(t, todayKey()); }, `${plural(overdue.length, "task")} moved to today.`)} disabled={busy}>Move all to today</Btn>}
          className="border-amber-200"
        >
          <ul className="space-y-2">{overdue.slice(0, 15).map((t) => row(t, true))}</ul>
          {overdue.length > 15 && <p className="mt-2 text-xs text-gray-500">+ {overdue.length - 15} more</p>}
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="New topics" action={<span className="text-xs text-gray-500">{study.filter((t) => t.done).length}/{study.length}</span>}>
          {study.length ? <ul className="space-y-2">{study.map((t) => row(t))}</ul> : (
            <EmptyState
              icon={<ListChecks size={22} />}
              title={off ? "Scheduled off day" : "Nothing scheduled"}
              body={off ? "No new topics are planned on your weekly off days. Revision due today still appears." : data.topics.length ? "Rebuild the plan to spread your pending topics, or add a task by hand." : "Add your chapters and topics first — the planner schedules those."}
            />
          )}
        </Card>

        <Card title="Revision" action={<span className="text-xs text-gray-500">{revision.filter((t) => t.done).length}/{revision.length}</span>}>
          {revision.length ? <ul className="space-y-2">{revision.map((t) => row(t))}</ul> : (
            <EmptyState icon={<Repeat size={22} />} title="No revision due" body={`Finish a topic and it returns after ${settings.revisionIntervals.join(", ")} days.`} />
          )}
        </Card>
      </div>

      {menu && <TaskMenu task={menu} onClose={() => setMenu(null)} actions={actions} run={run} busy={busy} />}
      {logging && <LogTime day={day} onClose={() => setLogging(false)} actions={actions} run={run} busy={busy} />}
      {adding && <AddTask day={day} topics={data.topics.filter((t) => t.status !== "done")} subjectName={subjectName} defaultMinutes={settings.defaultTopicMinutes} onClose={() => setAdding(false)} actions={actions} run={run} busy={busy} />}
    </div>
  );
}

function TaskMenu({ task, onClose, actions, run, busy }: { task: StudyTask; onClose: () => void; actions: PlannerViewProps["actions"]; run: PlannerViewProps["run"]; busy: boolean }) {
  const [date, setDate] = useState(task.date);
  const [minutes, setMinutes] = useState(task.minutes ?? 40);
  return (
    <Dialog
      title={task.title}
      description={`Scheduled for ${fmtDay(task.date)}`}
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn tone="primary" disabled={busy} onClick={() => { run(() => actions.updateTask(task, { date, minutes: Math.max(5, Math.round(minutes)) }), "Task updated."); onClose(); }}>Save</Btn>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Move to</span>
          <input type="date" className={fieldClass} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Minutes</span>
          <input type="number" min={5} max={300} step={5} className={fieldClass} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
        </label>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Btn disabled={busy} onClick={() => { run(() => actions.moveTask(task, addDays(todayKey(), 1)), "Moved to tomorrow."); onClose(); }}>Move to tomorrow</Btn>
        <Btn disabled={busy} onClick={() => { run(() => actions.updateTask(task, { skipped: !task.skipped, done: false }), task.skipped ? "Back in the plan." : "Task skipped."); onClose(); }}>
          <SkipForward size={16} /> {task.skipped ? "Un-skip" : "Skip"}
        </Btn>
        <Btn tone="danger" disabled={busy} onClick={() => { run(() => actions.deleteTask(task), "Removed from the plan."); onClose(); }}>
          <Trash2 size={16} /> Remove
        </Btn>
      </div>
      <p className="mt-3 text-xs text-gray-500">Removing a task leaves its topic in the syllabus — rebuilding the plan schedules it again.</p>
    </Dialog>
  );
}

function LogTime({ day, onClose, actions, run, busy }: { day: string; onClose: () => void; actions: PlannerViewProps["actions"]; run: PlannerViewProps["run"]; busy: boolean }) {
  const [date, setDate] = useState(day);
  const [minutes, setMinutes] = useState(45);
  return (
    <Dialog
      title="Log study time"
      description="Counts towards the daily target, the streak and your weekly totals."
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn tone="primary" disabled={busy || !minutes} onClick={() => { run(() => actions.logMinutes(date, minutes), `Logged ${fmtMinutes(minutes)}.`); onClose(); }}>Log time</Btn>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Date</span>
          <input type="date" className={fieldClass} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Minutes</span>
          <input type="number" min={5} max={900} step={5} className={fieldClass} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {[30, 45, 60, 90, 120].map((m) => (
          <button key={m} type="button" onClick={() => setMinutes(m)} className="rounded-full border border-gray-300 px-3 py-1 text-xs font-semibold text-gray-700 hover:border-emerald-300">{m}m</button>
        ))}
      </div>
    </Dialog>
  );
}

function AddTask({ day, topics, subjectName, defaultMinutes, onClose, actions, run, busy }: {
  day: string; topics: StudyTopic[]; subjectName: (s?: string) => string; defaultMinutes: number;
  onClose: () => void; actions: PlannerViewProps["actions"]; run: PlannerViewProps["run"]; busy: boolean;
}) {
  const [topicId, setTopicId] = useState(topics[0]?.id ?? "");
  const [kind, setKind] = useState<"study" | "revision">("study");
  const [minutes, setMinutes] = useState(defaultMinutes);

  if (!topics.length) {
    return (
      <Dialog title="Nothing left to schedule" onClose={onClose} footer={<Btn onClick={onClose}>Close</Btn>}>
        <p className="text-sm text-gray-600">Every topic is marked done, or no topics have been added yet. Add chapters in the Syllabus tab.</p>
      </Dialog>
    );
  }

  const bySubject = new Map<string, StudyTopic[]>();
  for (const t of topics) bySubject.set(t.subject, [...(bySubject.get(t.subject) ?? []), t]);

  return (
    <Dialog
      title="Add a task"
      description={fmtLongDay(day)}
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn tone="primary" disabled={busy || !topicId} onClick={() => {
            const topic = topics.find((t) => t.id === topicId);
            if (topic) run(() => actions.addTask(day, topic, kind, minutes), `Added to ${fmtDay(day)}.`);
            onClose();
          }}>Add to plan</Btn>
        </>
      }
    >
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-700">Topic</span>
        <select className={fieldClass} value={topicId} onChange={(e) => setTopicId(e.target.value)}>
          {[...bySubject.entries()].map(([subject, list]) => (
            <optgroup key={subject} label={subjectName(subject)}>
              {list.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Type</span>
          <select className={fieldClass} value={kind} onChange={(e) => setKind(e.target.value as "study" | "revision")}>
            <option value="study">Study (first pass)</option>
            <option value="revision">Revision</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Minutes</span>
          <input type="number" min={5} max={300} step={5} className={fieldClass} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
        </label>
      </div>
    </Dialog>
  );
}
