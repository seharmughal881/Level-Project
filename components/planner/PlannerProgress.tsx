"use client";

// Progress: daily consistency, weekly output, syllabus coverage and whether the pace adds up.
import { useState } from "react";
import { CalendarRange, Clock, Flame, ListChecks } from "lucide-react";
import { consistency, daySeries, fmtDay, fmtMinutes, overview, percent, plural, reminders, settingsOf, subjectProgress, totalMinutes, weekSeries } from "@/lib/planner";
import { Bar, Card, EmptyState, ProgressRing } from "@/components/student/ui";
import { ReminderRow, StatTile } from "./parts";
import type { PlannerViewProps } from "./types";
import { useSubjectName } from "./useSubjectName";

export default function PlannerProgress({ data, profile, go }: PlannerViewProps) {
  const [span, setSpan] = useState<7 | 14 | 30>(14);
  const subjectName = useSubjectName(profile.classId);

  const settings = settingsOf(data.plan);
  const o = overview(data);
  const subjects = subjectProgress(data);
  const series = daySeries(data, span);
  const weeks = weekSeries(data, 4);
  const cons = consistency(data.sessions, span);
  const peak = Math.max(settings.dailyMinutes, ...series.map((d) => d.minutes));
  const alerts = reminders(o).filter((r) => r.kind === "pace" || r.kind === "exam");

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile icon={<ListChecks size={18} />} label="Syllabus complete" value={`${o.percent}%`} hint={`${o.doneTopics} of ${o.totalTopics} topics`} tone={o.percent >= 60 ? "emerald" : o.percent >= 25 ? "amber" : "gray"} />
        <StatTile icon={<Clock size={18} />} label="Time logged" value={fmtMinutes(totalMinutes(data.sessions))} hint="since you started" />
        <StatTile icon={<Flame size={18} />} label="Current streak" value={o.streak} hint={`best ${plural(o.bestStreak, "day")}`} tone={o.streak >= 3 ? "emerald" : "gray"} />
        <StatTile icon={<CalendarRange size={18} />} label={`Consistency (${span}d)`} value={`${cons.percent}%`} hint={`${cons.studied} of ${cons.days} days studied`} tone={cons.percent >= 70 ? "emerald" : cons.percent >= 40 ? "amber" : "red"} />
      </div>

      <Card
        title="Daily study time"
        action={
          <div className="flex gap-1">
            {([7, 14, 30] as const).map((n) => (
              <button key={n} type="button" aria-pressed={span === n} onClick={() => setSpan(n)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${span === n ? "bg-[#E8F3EA] text-[#2f855a]" : "text-gray-600 hover:bg-gray-50"}`}>{n}d</button>
            ))}
          </div>
        }
      >
        {data.sessions.length === 0 ? (
          <EmptyState icon={<Clock size={22} />} title="No study time logged yet" body="Tick a task off in Today, or use “Log study time”, and your daily record starts here." />
        ) : (
          <>
            <div className="flex h-40 items-end gap-1 border-b border-gray-200 pb-0" role="img" aria-label={`Study minutes for the last ${span} days`}>
              {series.map((d) => (
                <div key={d.date} className="flex h-full flex-1 flex-col justify-end" title={`${fmtDay(d.date)} · ${fmtMinutes(d.minutes)} · ${d.done}/${d.planned} tasks`}>
                  <div
                    className={`mx-auto w-full max-w-[26px] rounded-t ${d.met ? "bg-[#2f855a]" : d.minutes ? "bg-emerald-300" : "bg-gray-100"}`}
                    style={{ height: `${Math.max(2, Math.round((d.minutes / peak) * 150))}px` }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex gap-1">
              {series.map((d, i) => (
                <span key={d.date} className="flex-1 text-center text-[10px] text-gray-500">{span <= 14 || i % 5 === 0 ? d.date.slice(8) : ""}</span>
              ))}
            </div>
            <p className="mt-2 text-xs text-gray-500">Dark bars met your {fmtMinutes(settings.dailyMinutes)} daily target.</p>
          </>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Weekly summary">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[11px] uppercase tracking-wide text-gray-500">
                  <th className="pb-2 text-left font-semibold">Week</th>
                  <th className="pb-2 text-left font-semibold">Studied</th>
                  <th className="pb-2 text-left font-semibold">Tasks</th>
                  <th className="pb-2 text-left font-semibold">Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {[...weeks].reverse().map((w) => {
                  const p = percent(w.minutes, w.target);
                  return (
                    <tr key={w.start}>
                      <td className="py-2.5 text-gray-700">{fmtDay(w.start, { day: "numeric", month: "short" })} – {fmtDay(w.end, { day: "numeric", month: "short" })}</td>
                      <td className="py-2.5 font-semibold text-gray-900">{fmtMinutes(w.minutes)}</td>
                      <td className="py-2.5 text-gray-600">{w.done}/{w.planned}</td>
                      <td className="w-32 py-2.5">
                        <Bar percent={p} tone={p >= 100 ? "emerald" : p >= 60 ? "sky" : "amber"} />
                        <span className="text-[11px] text-gray-500">{p}% of {fmtMinutes(w.target)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Pace check">
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
            <ProgressRing percent={o.percent} size={116} stroke={11} label="syllabus" />
            <div className="min-w-0 flex-1 space-y-2">
              {alerts.map((r) => <ReminderRow key={r.id} reminder={r} onGo={go} />)}
              <p className="text-xs text-gray-500">
                {plural(o.pendingTopics, "topic")} left ({fmtMinutes(o.pendingMinutes)}) over {plural(o.studyDaysLeft, "study day")} before the revision window.
              </p>
            </div>
          </div>
        </Card>
      </div>

      <Card title="Subject breakdown">
        {subjects.length === 0 ? (
          <EmptyState title="No subjects on this plan" cta={{ href: "/student/settings", label: "Choose subjects" }} />
        ) : (
          <ul className="space-y-4">
            {[...subjects].sort((a, b) => a.percent - b.percent).map((s) => (
              <li key={s.subject}>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-gray-900">{subjectName(s.subject)}</span>
                  <span className="text-xs text-gray-500">
                    {s.done}/{s.total} topics · {s.chapters} chapter{s.chapters === 1 ? "" : "s"} · {fmtMinutes(s.minutes - s.doneMinutes)} left · <strong className="text-gray-800">{s.percent}%</strong>
                  </span>
                </div>
                <Bar percent={s.percent} tone={s.percent >= 70 ? "emerald" : s.percent >= 30 ? "sky" : "amber"} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
