"use client";

// Shared visuals for the engagement system. Kept apart from components/student/ui.tsx so the
// engagement feature owns its own primitives.
//
// Two rules run through all of it:
//   • Calm by default. No confetti, no sound, no modal that interrupts study. Progress is shown
//     once, where it is relevant, and movement is suppressed under prefers-reduced-motion.
//   • Every chart is one series of the student's own data, drawn in one hue, light to dark, with a
//     real table underneath it so the figures can be read without relying on colour.
import type { ReactNode } from "react";
import {
  Award, BookMarked, BookOpen, BookOpenCheck, BrainCircuit, CalendarCheck, CalendarCheck2, CalendarRange, CalendarX2,
  CheckCheck, CircleCheck, Crown, Files, Flag, Flame, Layers, LibraryBig, ListChecks, Lock, Medal, NotebookPen,
  PieChart, RotateCcw, Sparkles, Target, TrendingUp, Trophy,
} from "lucide-react";

/** Sequential single-hue ramp, light → dark, for the activity calendar. */
export const ACTIVITY_LEVELS = ["#EFF1F0", "#BFE0CC", "#8CC9A6", "#58A87D", "#2F855A"] as const;

/** Four steps of one hue for badge tiers, so a higher tier simply reads as deeper. */
const TIER_STYLES: Record<number, string> = {
  1: "bg-[#E8F3EA] text-[#2f855a] ring-[#BFE0CC]",
  2: "bg-[#D4EADC] text-[#276749] ring-[#8CC9A6]",
  3: "bg-[#2f855a] text-white ring-[#2f855a]",
  4: "bg-[#1C5C3E] text-white ring-[#1C5C3E]",
};

const ICONS: Record<string, React.ComponentType<{ size?: number | string; className?: string }>> = {
  Award, BookMarked, BookOpen, BookOpenCheck, BrainCircuit, CalendarCheck, CalendarCheck2, CalendarRange, CalendarX2,
  CheckCheck, CircleCheck, Crown, Files, Flag, Flame, Layers, LibraryBig, ListChecks, Medal, NotebookPen,
  PieChart, RotateCcw, Sparkles, Target, TrendingUp, Trophy,
};

/** A badge's icon, or a neutral fallback when the catalogue names one this build does not carry. */
export function BadgeIcon({ name, size = 20 }: { name: string; size?: number }) {
  const Icon = ICONS[name] ?? Award;
  return <Icon size={size} />;
}

export function BadgeMedal({ icon, tier, earned, size = 48 }: { icon: string; tier: number; earned: boolean; size?: number }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full ring-1 ${earned ? TIER_STYLES[tier] ?? TIER_STYLES[1] : "bg-gray-100 text-gray-300 ring-gray-200"}`}
    >
      {earned ? <BadgeIcon name={icon} size={Math.round(size * 0.44)} /> : <Lock size={Math.round(size * 0.38)} />}
    </span>
  );
}

/** A headline figure with its label. Used for the statistics grids. */
export function StatTile({ label, value, hint, icon, tone = "plain" }: { label: string; value: ReactNode; hint?: string; icon?: ReactNode; tone?: "plain" | "accent" }) {
  return (
    <div className={`rounded-xl border p-4 ${tone === "accent" ? "border-[#BFE0CC] bg-[#F4FAF6]" : "border-gray-200 bg-white"}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-gray-600">{label}</p>
        {icon && <span className="text-[#2f855a]">{icon}</span>}
      </div>
      <p className="mt-1 text-2xl font-black leading-tight text-gray-900">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] leading-snug text-gray-500">{hint}</p>}
    </div>
  );
}

/** A labelled progress bar: value against a target the student set. */
export function Meter({ value, target, label, caption, tone = "emerald" }: { value: number; target: number; label?: string; caption?: ReactNode; tone?: "emerald" | "amber" | "gray" }) {
  const percent = target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;
  const fill = tone === "amber" ? "bg-amber-500" : tone === "gray" ? "bg-gray-400" : "bg-[#2f855a]";
  return (
    <div>
      {label && (
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          <span className="text-sm font-medium text-gray-700">{label}</span>
          <span className="text-sm font-semibold text-gray-900">
            {value}
            <span className="font-medium text-gray-400"> / {target}</span>
          </span>
        </div>
      )}
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100" role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={target} aria-label={label ?? "Progress"}>
        <div className={`h-full rounded-full ${fill} transition-[width] duration-700 motion-reduce:transition-none`} style={{ width: `${percent}%` }} />
      </div>
      {caption && <p className="mt-1.5 text-xs text-gray-600">{caption}</p>}
    </div>
  );
}

export interface CalendarDay {
  day: string;
  papers: number;
  challenge: boolean;
  future?: boolean;
}

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * The activity calendar: one column per week, one row per weekday, shaded by how many papers the
 * student studied. It is a real table, so the same information is available to a screen reader and
 * in print; empty days also carry a ring, so "nothing" does not depend on colour alone.
 */
export function ActivityCalendar({ weeks, title = "Study activity" }: { weeks: CalendarDay[][]; title?: string }) {
  const levelOf = (d: CalendarDay) => (d.papers <= 0 ? (d.challenge ? 1 : 0) : d.papers === 1 ? 1 : d.papers === 2 ? 2 : d.papers <= 4 ? 3 : 4);
  const describe = (d: CalendarDay) => {
    if (d.future) return `${d.day}: still to come`;
    const bits = [d.papers > 0 ? `${d.papers} paper${d.papers === 1 ? "" : "s"}` : "no papers", d.challenge ? "daily challenge done" : null].filter(Boolean);
    return `${d.day}: ${bits.join(", ")}`;
  };

  return (
    <figure className="overflow-x-auto">
      <table className="border-separate border-spacing-[3px]">
        <caption className="sr-only">{title}, by day. Each cell gives the number of papers studied on that day.</caption>
        <tbody>
          {WEEKDAY_LABELS.map((label, row) => (
            <tr key={label}>
              <th scope="row" className="pr-1 text-right align-middle text-[10px] font-medium text-gray-400">
                {row % 2 === 1 ? label : ""}
                <span className="sr-only">{row % 2 === 1 ? "" : label}</span>
              </th>
              {weeks.map((week, col) => {
                const d = week[row];
                if (!d) return <td key={col} className="h-3 w-3" />;
                const level = levelOf(d);
                return (
                  <td key={d.day} className="p-0">
                    <span
                      title={describe(d)}
                      aria-label={describe(d)}
                      className={`block h-3 w-3 rounded-[3px] ${level === 0 ? "ring-1 ring-inset ring-gray-200" : ""} ${d.future ? "opacity-40" : ""}`}
                      style={{ backgroundColor: d.future ? "#FFFFFF" : ACTIVITY_LEVELS[level] }}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <figcaption className="mt-2 flex items-center gap-1.5 text-[11px] text-gray-500">
        <span>Quieter</span>
        {ACTIVITY_LEVELS.map((c, i) => (
          <span key={c} className={`h-3 w-3 rounded-[3px] ${i === 0 ? "ring-1 ring-inset ring-gray-200" : ""}`} style={{ backgroundColor: c }} aria-hidden />
        ))}
        <span>Busier</span>
      </figcaption>
    </figure>
  );
}

export interface BarDatum {
  label: string;
  value: number;
  /** Shown in the tooltip instead of the bare value. */
  caption?: string;
  /**
   * A stable key, when the label is not unique. Day-of-month labels repeat across months, and
   * two bars keyed the same would collide in the DOM.
   */
  id?: string;
}

/**
 * A single-series bar chart. Thin marks, rounded data-ends, no gridlines, and the numbers are
 * available on hover and to screen readers — the figures are the point, not the decoration.
 */
export function MiniBars({ data, unit = "", height = 96, highlight }: { data: BarDatum[]; unit?: string; height?: number; highlight?: (d: BarDatum) => boolean }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <figure>
      <div className="flex items-end gap-1.5" style={{ height }} role="list">
        {data.map((d) => {
          const h = d.value > 0 ? Math.max(3, Math.round((d.value / max) * height)) : 2;
          const on = highlight?.(d) ?? false;
          return (
            <div key={d.id ?? d.label} role="listitem" className="group relative flex flex-1 flex-col items-center justify-end" title={d.caption ?? `${d.label}: ${d.value}${unit}`}>
              <span
                aria-label={d.caption ?? `${d.label}: ${d.value}${unit}`}
                style={{ height: h }}
                className={`w-full rounded-t-[4px] transition-[height] duration-500 motion-reduce:transition-none ${d.value > 0 ? (on ? "bg-[#1C5C3E]" : "bg-[#58A87D]") : "bg-gray-200"}`}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex gap-1.5">
        {data.map((d) => (
          <span key={d.id ?? d.label} className="flex-1 truncate text-center text-[10px] text-gray-400">{d.label}</span>
        ))}
      </div>
    </figure>
  );
}

/** Sub-navigation inside a page. */
export function SegmentedTabs<T extends string>({ tabs, active, onChange }: { tabs: { id: T; label: string; count?: number }[]; active: T; onChange: (id: T) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-white p-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          aria-pressed={active === t.id}
          className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${active === t.id ? "bg-[#E8F3EA] text-[#2f855a]" : "text-gray-700 hover:bg-gray-50"}`}
        >
          {t.label}
          {t.count !== undefined && <span className="rounded-full bg-white px-1.5 text-xs text-gray-500 ring-1 ring-gray-200">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** A short, factual line of encouragement. Never congratulates the student for doing nothing. */
export function Nudge({ children, tone = "calm" }: { children: ReactNode; tone?: "calm" | "warm" }) {
  return (
    <p className={`rounded-lg px-3 py-2 text-xs ${tone === "warm" ? "bg-amber-50 text-amber-800" : "bg-[#F4FAF6] text-[#276749]"}`}>{children}</p>
  );
}
