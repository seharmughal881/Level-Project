"use client";

// Month view of the whole plan: how loaded each day is, which days are off, where the revision
// window starts and when the paper is.
import { useState } from "react";
import { ChevronLeft, ChevronRight, ListChecks } from "lucide-react";
import { addDays, diffDays, fmtDay, fmtLongDay, fmtMinutes, isOffDay, minutesByDay, parseDay, percent, planWindow, relativeDay, settingsOf, tasksFor, todayKey, MONTHS } from "@/lib/planner";
import { Card, EmptyState } from "@/components/student/ui";
import { Btn, TaskRow } from "./parts";
import type { StudyTask } from "@/lib/data";
import type { PlannerViewProps } from "./types";
import { useSubjectName } from "./useSubjectName";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function PlannerCalendar({ data, actions, run, busy, profile, go }: PlannerViewProps) {
  const [cursor, setCursor] = useState(() => todayKey().slice(0, 7)); // YYYY-MM
  const [selected, setSelected] = useState(todayKey());
  const subjectName = useSubjectName(profile.classId);

  const settings = settingsOf(data.plan);
  const win = planWindow(data.plan, todayKey());
  const [year, month] = cursor.split("-").map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDow = (new Date(year, month - 1, 1).getDay() + 6) % 7; // Monday-first grid
  const shiftMonth = (by: number) => {
    const d = new Date(year, month - 1 + by, 1);
    setCursor(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  const selectedTasks = tasksFor(data.tasks, selected);
  const chapterName = (id?: string) => data.chapters.find((c) => c.id === id)?.name;

  // Indexed once for the whole grid: a lookup per cell walked every task and every session.
  const tasksByDate = new Map<string, StudyTask[]>();
  for (const t of data.tasks) {
    const q = tasksByDate.get(t.date);
    if (q) q.push(t); else tasksByDate.set(t.date, [t]);
  }
  const minutesIndex = minutesByDay(data.sessions);

  return (
    <div className="space-y-5">
      <Card>
        <div className="mb-4 flex items-center gap-2">
          <Btn onClick={() => shiftMonth(-1)}><ChevronLeft size={16} /></Btn>
          <h3 className="flex-1 text-center text-base font-semibold text-gray-900">{MONTHS[month - 1]} {year}</h3>
          <Btn onClick={() => shiftMonth(1)}><ChevronRight size={16} /></Btn>
          <Btn onClick={() => { setCursor(todayKey().slice(0, 7)); setSelected(todayKey()); }}>This month</Btn>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {DOW.map((d) => <div key={d} className="pb-1 text-center text-[11px] font-bold uppercase tracking-wide text-gray-500">{d}</div>)}
          {Array.from({ length: firstDow }, (_, i) => <div key={`pad${i}`} aria-hidden />)}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const date = `${cursor}-${String(i + 1).padStart(2, "0")}`;
            const dayTasks = tasksByDate.get(date) ?? [];
            const done = dayTasks.filter((t) => t.done).length;
            const mins = minutesIndex.get(date) ?? 0;
            const isToday = date === todayKey();
            const isExam = data.plan.examDate === date;
            const inRevision = !!win && diffDays(win.revisionStart, date) >= 0 && diffDays(date, win.exam) >= 0;
            const subjectsOnDay = [...new Set(dayTasks.map((t) => t.subject).filter(Boolean))].slice(0, 4);

            return (
              <button
                key={date}
                type="button"
                onClick={() => setSelected(date)}
                aria-pressed={selected === date}
                aria-label={`${fmtLongDay(date)}: ${dayTasks.length} task${dayTasks.length === 1 ? "" : "s"}`}
                className={`flex min-h-[72px] flex-col gap-1 overflow-hidden rounded-lg border p-1.5 text-left transition
                  ${isExam ? "border-red-300 bg-red-50" : selected === date ? "border-[#2f855a] bg-[#E8F3EA]" : isToday ? "border-[#2f855a] bg-white ring-2 ring-emerald-100" : isOffDay(date, settings.offDays) ? "border-gray-200 bg-gray-50" : "border-gray-200 bg-white hover:border-emerald-300"}`}
              >
                <span className="text-xs font-bold text-gray-600">{i + 1}{isExam ? " 🎓" : inRevision ? " 🔁" : ""}</span>
                {dayTasks.length > 0 && (
                  <span className="h-1 w-full overflow-hidden rounded-full bg-gray-200">
                    <span className="block h-full rounded-full bg-[#2f855a]" style={{ width: `${percent(done, dayTasks.length)}%` }} />
                  </span>
                )}
                <span className="flex flex-wrap gap-0.5">
                  {subjectsOnDay.map((subject) => <span key={subject} className="h-1.5 w-1.5 rounded-full bg-[#2f855a]/60" aria-hidden />)}
                </span>
                <span className="mt-auto w-full truncate text-[10px] text-gray-500">
                  {dayTasks.length ? `${done}/${dayTasks.length}` : ""}{mins ? `${dayTasks.length ? " · " : ""}${fmtMinutes(mins)}` : ""}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-gray-500">
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded border-2 border-[#2f855a]" aria-hidden /> Today</span>
          <span>🔁 Final revision window{win && ` (from ${fmtDay(win.revisionStart)})`}</span>
          <span>🎓 Exam day</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-gray-200 bg-gray-50" aria-hidden /> Off day</span>
          <span>The bar shows tasks completed that day.</span>
        </div>
      </Card>

      <Card
        title={fmtLongDay(selected)}
        action={<span className="text-xs text-gray-500">{relativeDay(selected)}</span>}
      >
        {selectedTasks.length ? (
          <ul className="space-y-2">
            {selectedTasks.map((t) => (
              <li key={t.id}>
                <TaskRow
                  task={t}
                  subjectName={subjectName(t.subject)}
                  chapterName={chapterName(t.chapterId)}
                  onToggle={() => run(() => actions.toggleTask(t), t.done ? "Marked as not done." : `Done — ${fmtMinutes(t.minutes ?? 0)} logged.`)}
                  busy={busy}
                />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<ListChecks size={22} />}
            title="Nothing planned"
            body={isOffDay(selected, settings.offDays) ? "This weekday is one of your off days." : parseDay(selected) && diffDays(todayKey(), selected) < 0 ? "This day is in the past." : "Rebuild the plan, or add a task from the Today tab."}
          />
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Btn onClick={() => go("today")}>Open Today</Btn>
          {!!win && <Btn onClick={() => { setCursor(win.exam.slice(0, 7)); setSelected(win.exam); }}>Jump to exam day · {fmtDay(win.exam)}</Btn>}
          <Btn onClick={() => setSelected(addDays(selected, 1))}>Next day</Btn>
        </div>
      </Card>
    </div>
  );
}
