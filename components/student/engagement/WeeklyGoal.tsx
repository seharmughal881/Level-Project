"use client";

// Weekly study goals. The target is the one on the student's profile; progress is the distinct
// papers they opened, completed or revised this week. Past weeks are shown exactly as recorded —
// a week that was missed is shown as missed.
import Link from "next/link";
import { Target } from "lucide-react";
import type { EngagementSummary, WeekSummary } from "@/lib/engagement";
import { Card } from "../ui";
import { Meter, Nudge } from "./ui";

const dayInitials = ["M", "T", "W", "T", "F", "S", "S"];

const rangeLabel = (w: WeekSummary) => {
  const from = new Date(`${w.start}T00:00:00`);
  const to = new Date(`${w.end}T00:00:00`);
  const sameMonth = from.getMonth() === to.getMonth();
  return `${from.toLocaleDateString("en-PK", { day: "numeric", month: sameMonth ? undefined : "short" })}–${to.toLocaleDateString("en-PK", { day: "numeric", month: "short" })}`;
};

export default function WeeklyGoal({ summary, showHistory = true }: { summary: EngagementSummary; showHistory?: boolean }) {
  const { week } = summary;
  const left = Math.max(0, week.target - week.papers);
  const daysLeft = week.days.filter((d) => d.future).length;

  return (
    <Card title="This week's goal" action={<Target size={18} className="text-[#2f855a]" />}>
      <Meter
        value={week.papers}
        target={week.target}
        label="Papers this week"
        caption={
          week.met
            ? "Goal reached for this week. Anything more is a bonus."
            : left === 0
              ? "One more to go."
              : `${left} more paper${left === 1 ? "" : "s"} to reach your goal${daysLeft > 0 ? `, ${daysLeft} day${daysLeft === 1 ? "" : "s"} left` : " — the week ends today"}.`
        }
        tone={week.met ? "emerald" : "amber"}
      />

      <div className="mt-4 flex gap-1.5" role="list" aria-label="Papers studied each day this week">
        {week.days.map((d, i) => (
          <div key={d.day} role="listitem" className="flex-1 text-center" title={`${d.day}: ${d.papers} paper${d.papers === 1 ? "" : "s"}${d.challenge ? ", challenge done" : ""}`}>
            <span className={`block rounded-md py-1.5 text-xs font-semibold ${d.future ? "bg-gray-50 text-gray-300" : d.papers > 0 ? "bg-[#E8F3EA] text-[#2f855a]" : "bg-gray-100 text-gray-400"}`}>
              {d.papers > 0 ? d.papers : "·"}
            </span>
            <span className="mt-0.5 block text-[10px] text-gray-400">{dayInitials[i]}</span>
          </div>
        ))}
      </div>

      <div className="mt-3">
        {summary.weeksMet > 0 ? (
          <Nudge>
            You have hit this goal in <strong>{summary.weeksMet}</strong> finished week{summary.weeksMet === 1 ? "" : "s"}
            {summary.weekStreak > 1 && <>, the last <strong>{summary.weekStreak}</strong> in a row</>}.
          </Nudge>
        ) : (
          <Nudge>Hit the goal once and it starts counting. <Link href="/student/settings" className="font-medium underline underline-offset-2">Change the target</Link> if it is too high.</Nudge>
        )}
      </div>

      {showHistory && (
        <div className="mt-4 border-t border-gray-100 pt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Recent weeks</p>
          <ul className="space-y-2">
            {summary.weeks.filter((w) => !w.current).slice(0, 6).map((w) => (
              <li key={w.start} className="flex items-center gap-3 text-xs">
                <span className="w-20 shrink-0 text-gray-500">{rangeLabel(w)}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                  <span className={`block h-full rounded-full ${w.met ? "bg-[#2f855a]" : "bg-gray-300"}`} style={{ width: `${w.percent}%` }} />
                </span>
                <span className={`w-16 shrink-0 text-right font-medium ${w.met ? "text-[#2f855a]" : "text-gray-500"}`}>{w.papers}/{w.target}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
