"use client";

// Daily learning streak: how many days in a row the student has studied, their best run, and a
// calendar of the weeks behind it. A day counts when a paper was opened, completed or revised, or
// the daily challenge was finished — nothing else creates one.
import { Flame } from "lucide-react";
import { calendarWeeks, type EngagementSummary } from "@/lib/engagement";
import { Card } from "../ui";
import { ActivityCalendar, Nudge, StatTile } from "./ui";

export default function StreakCard({ summary, weeks = 18, showCalendar = true }: { summary: EngagementSummary; weeks?: number; showCalendar?: boolean }) {
  const { streak } = summary;
  const grid = calendarWeeks(summary.activity, weeks, summary.now);

  return (
    <Card title="Learning streak" action={<Flame size={18} className={streak.current > 0 ? "text-orange-500" : "text-gray-300"} />}>
      <div className="flex items-end gap-4">
        <div>
          <p className="text-4xl font-black leading-none text-gray-900">{streak.current}</p>
          <p className="mt-1 text-xs font-medium text-gray-600">day{streak.current === 1 ? "" : "s"} in a row</p>
        </div>
        <div className="flex-1 border-l border-gray-100 pl-4 text-xs text-gray-600">
          <p>Best run: <strong className="text-gray-900">{streak.longest}</strong> day{streak.longest === 1 ? "" : "s"}</p>
          <p className="mt-0.5">Studied on <strong className="text-gray-900">{streak.activeDays}</strong> day{streak.activeDays === 1 ? "" : "s"} altogether</p>
        </div>
      </div>

      <div className="mt-3">
        {streak.activeDays === 0 ? (
          <Nudge>Open any past paper and today becomes the first day of your streak.</Nudge>
        ) : streak.atRisk ? (
          <Nudge tone="warm">Your {streak.current}-day streak is still alive. Anything you study today keeps it going.</Nudge>
        ) : streak.activeToday ? (
          <Nudge>Today is counted. {streak.current >= streak.longest && streak.current > 1 ? "This is your best run so far." : "Keep it steady."}</Nudge>
        ) : (
          <Nudge>Study on any day to start a new streak.</Nudge>
        )}
      </div>

      {showCalendar && (
        <div className="mt-4 border-t border-gray-100 pt-4">
          <ActivityCalendar weeks={grid} title={`Study activity over the last ${weeks} weeks`} />
        </div>
      )}
    </Card>
  );
}

/** The three streak figures on their own, for the statistics page. */
export function StreakTiles({ summary }: { summary: EngagementSummary }) {
  const { streak } = summary;
  return (
    <>
      <StatTile label="Current streak" value={`${streak.current} d`} hint={streak.activeToday ? "today counted" : streak.current > 0 ? "today still open" : "no run going"} tone={streak.current > 0 ? "accent" : "plain"} />
      <StatTile label="Best streak" value={`${streak.longest} d`} hint="your longest run" />
      <StatTile label="Study days" value={streak.activeDays} hint={streak.firstDay ? `since ${new Date(`${streak.firstDay}T00:00:00`).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })}` : "no activity yet"} />
    </>
  );
}
