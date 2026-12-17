"use client";

// Small pieces shared by the planner views. Styling follows components/student/ui.tsx: the same
// emerald palette, the same rounded cards. No new dependencies.
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, Flame, Info, ListChecks, Repeat, Target, TrendingUp, X } from "lucide-react";
import { viewerPath } from "@/lib/papers/model";
import { parseKey } from "@/lib/data/metrics";
import type { StudyTask } from "@/lib/data";
import { fmtMinutes, plural, type Reminder, type ReminderKind, type ReminderLevel, type ScheduleStats } from "@/lib/planner";

/**
 * What a rebuild actually did, in one line. The views share it so that the Rebuild button and
 * the settings page explain the same outcome, including the cases where topics could not be
 * placed — the student needs the real reason, not a guess at the daily target.
 */
export function rebuildMessage(stats: ScheduleStats | null, prefix = "Plan rebuilt"): string {
  if (!stats) return "Set the date of your first paper in the future first, then rebuild.";
  if (stats.unscheduled) {
    const left = plural(stats.unscheduled, "topic");
    return stats.reason === "all-days-off"
      ? `${prefix}, but ${left} could not be placed: every day before the revision window is an off day. Clear an off day to make room.`
      : `${prefix}, but ${left} could not be placed: your first paper falls inside the days kept free for revision, so there is no study day left. Shorten that buffer in Settings to schedule new topics.`;
  }
  if (stats.overflow) {
    return `${prefix} — ${plural(stats.overflow, "topic")} past your ${fmtMinutes(stats.targetPerDay)} target; scheduled anyway and marked Extra.`;
  }
  const base = `${prefix}: ${plural(stats.topicsScheduled, "topic")} across ${plural(stats.studyDays, "study day")}.`;
  return stats.carried ? `${base} ${plural(stats.carried, "topic")} kept the task already waiting.` : base;
}

export const fieldClass = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2f855a] focus:ring-2 focus:ring-emerald-100";

export const LEVEL_STYLE: Record<ReminderLevel, string> = {
  ok: "border-emerald-200 bg-emerald-50 text-emerald-900",
  info: "border-sky-200 bg-sky-50 text-sky-900",
  warn: "border-amber-200 bg-amber-50 text-amber-900",
  bad: "border-red-200 bg-red-50 text-red-900",
};

const REMINDER_ICON: Record<ReminderKind, typeof Target> = {
  exam: CalendarClock, syllabus: ListChecks, overdue: AlertTriangle,
  target: Target, streak: Flame, pace: TrendingUp, revision: Repeat,
};

/** A reminder; clickable when it points at another planner view. */
export function ReminderRow({ reminder, onGo }: { reminder: Reminder; onGo?: (view: NonNullable<Reminder["view"]>) => void }) {
  const Icon = REMINDER_ICON[reminder.kind] ?? Info;
  const body = (
    <>
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden />
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{reminder.title}</span>
        <span className="block text-xs opacity-80">{reminder.detail}</span>
      </span>
    </>
  );
  const className = `flex w-full items-start gap-3 rounded-xl border p-3 text-left ${LEVEL_STYLE[reminder.level]}`;
  if (!reminder.view || !onGo) return <div className={className}>{body}</div>;
  return <button type="button" onClick={() => onGo(reminder.view!)} className={`${className} transition hover:brightness-[0.98]`}>{body}</button>;
}

export function StatTile({ label, value, hint, tone = "gray", icon }: { label: string; value: ReactNode; hint?: string; tone?: "gray" | "emerald" | "amber" | "red"; icon?: ReactNode }) {
  const tones = { gray: "bg-gray-100 text-gray-700", emerald: "bg-emerald-50 text-emerald-700", amber: "bg-amber-50 text-amber-700", red: "bg-red-50 text-red-600" };
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      {icon && <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}>{icon}</span>}
      <div className="min-w-0">
        <p className="text-2xl font-black leading-none text-gray-900">{value}</p>
        <p className="mt-1 text-xs font-medium text-gray-700">{label}</p>
        {hint && <p className="truncate text-[11px] text-gray-500">{hint}</p>}
      </div>
    </div>
  );
}

/** Checkbox + title + meta for one scheduled task. The chapter sweep has no topic to tick off. */
export function TaskRow({ task, subjectName, chapterName, onToggle, onMenu, showDate, busy }: {
  task: StudyTask;
  subjectName: string;
  chapterName?: string;
  onToggle: () => void;
  onMenu?: () => void;
  showDate?: string;
  /** A write is in flight: the tick is held so a second tap cannot log the same task twice. */
  busy?: boolean;
}) {
  const ref = task.paperKey ? parseKey(task.paperKey) : null;
  const meta = [subjectName, chapterName].filter(Boolean).join(" · ");
  return (
    <div className={`flex items-center gap-3 rounded-xl border p-3 ${task.done ? "border-emerald-100 bg-emerald-50/40" : task.skipped ? "border-gray-200 bg-gray-50" : "border-gray-200 bg-white"}`}>
      <button
        type="button"
        onClick={onToggle}
        disabled={busy}
        aria-pressed={task.done}
        aria-label={task.done ? `Mark “${task.title}” as not done` : `Mark “${task.title}” as done`}
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition disabled:cursor-not-allowed disabled:opacity-60 ${task.done ? "border-[#2f855a] bg-[#2f855a] text-white" : "border-gray-300 text-transparent hover:border-[#2f855a]"}`}
      >
        <CheckCircle2 size={14} />
      </button>
      <div className="min-w-0 flex-1">
        {ref ? (
          <Link href={viewerPath(ref)} className={`block truncate text-sm font-semibold hover:text-[#2f855a] ${task.done ? "text-gray-500 line-through" : "text-gray-900"}`}>{task.title}</Link>
        ) : (
          <p className={`truncate text-sm font-semibold ${task.done ? "text-gray-500 line-through" : "text-gray-900"}`}>{task.title}</p>
        )}
        <p className="truncate text-xs text-gray-500">
          {showDate && <span className="font-medium text-gray-600">{showDate} · </span>}
          {meta}
          {task.skipped && " · skipped"}
        </p>
      </div>
      {task.kind === "revision" && (
        <span className="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
          {task.round === "final" ? "Final" : `Revision ${task.round ?? ""}`.trim()}
        </span>
      )}
      {task.overflow && <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">Extra</span>}
      <span className="shrink-0 whitespace-nowrap text-xs font-medium text-gray-500"><Clock size={12} className="mr-1 inline" aria-hidden />{fmtMinutes(task.minutes ?? 0)}</span>
      {onMenu && (
        <button type="button" onClick={onMenu} aria-label={`Options for ${task.title}`} className="shrink-0 rounded-md px-2 py-1 text-gray-500 hover:bg-gray-100 hover:text-gray-700">⋯</button>
      )}
    </div>
  );
}

/** Minimal modal: focus moves in on open, Escape and the backdrop close it. */
export function Dialog({ title, description, children, onClose, footer }: { title: string; description?: string; children: ReactNode; onClose: () => void; footer?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    box.current?.querySelector<HTMLElement>("input,textarea,select,button")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} className="max-h-[88vh] w-full max-w-lg overflow-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-gray-900">{title}</h3>
            {description && <p className="mt-1 text-xs text-gray-500">{description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-700"><X size={18} /></button>
        </div>
        {children}
        {footer && <div className="mt-5 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

export function Btn({ children, onClick, tone = "ghost", type = "button", disabled, className = "" }: {
  children: ReactNode; onClick?: () => void; tone?: "primary" | "ghost" | "danger"; type?: "button" | "submit"; disabled?: boolean; className?: string;
}) {
  const tones = {
    primary: "bg-[#2f855a] text-white hover:bg-[#276749] border-[#2f855a]",
    ghost: "bg-white text-gray-700 hover:bg-gray-50 border-gray-300",
    danger: "bg-white text-red-700 hover:bg-red-50 border-red-200",
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${tones[tone]} ${className}`}>
      {children}
    </button>
  );
}

/** Weekday picker used for off days, 0 = Sunday to match StudyPlan.offDays. */
export function DayPicker({ value, onChange }: { value: number[]; onChange: (next: number[]) => void }) {
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return (
    <div className="flex flex-wrap gap-1.5">
      {names.map((n, i) => {
        const on = value.includes(i);
        return (
          <button key={n} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((d) => d !== i) : [...value, i])}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${on ? "border-[#2f855a] bg-[#2f855a] text-white" : "border-gray-300 bg-white text-gray-700 hover:border-emerald-300"}`}>
            {n}
          </button>
        );
      })}
    </div>
  );
}
