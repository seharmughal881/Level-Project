"use client";

// Personal learning statistics — the student's own record and nothing else.
//
// Every figure traces to a record they created: papers opened, completed and revised, the days
// they studied, and the daily challenges they finished. Where there is not enough data to say
// something, the panel says so rather than drawing a flat line.
import { BookMarked, CheckCircle2, Eye, NotebookPen, RotateCcw, Sparkles } from "lucide-react";
import { calendarWeeks, type EngagementSummary } from "@/lib/engagement";
import { getSubject } from "@/lib/papers/taxonomy";
import { Card, EmptyState } from "../ui";
import { StreakTiles } from "./StreakCard";
import { ActivityCalendar, MiniBars, StatTile } from "./ui";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** Three-hour blocks keep the hour chart readable on a phone. */
const HOUR_BLOCKS: [string, number, number][] = [
  ["12–3a", 0, 3], ["3–6a", 3, 6], ["6–9a", 6, 9], ["9–12p", 9, 12],
  ["12–3p", 12, 15], ["3–6p", 15, 18], ["6–9p", 18, 21], ["9–12a", 21, 24],
];

export default function LearningStats({ summary }: { summary: EngagementSummary }) {
  const { profile, challenge } = summary;
  const subjectName = (slug: string) => (profile.classId && getSubject(profile.classId, slug)?.name) || slug;
  const nothingYet = summary.viewed === 0 && summary.completed === 0 && challenge.played === 0;

  if (nothingYet) {
    return (
      <Card title="Your statistics">
        <EmptyState
          title="Nothing recorded yet"
          body="Open a past paper or finish a daily challenge and your statistics start building here. Everything stays on this device."
          cta={{ href: `/past-papers/${profile.classId}`, label: "Browse papers" }}
        />
      </Card>
    );
  }

  const weekdayData = WEEKDAYS.map((label, i) => ({ label, value: summary.byWeekday[i], caption: `${label}: ${summary.byWeekday[i]} paper${summary.byWeekday[i] === 1 ? "" : "s"}` }));
  const busiestWeekday = weekdayData.reduce((a, b) => (b.value > a.value ? b : a), weekdayData[0]);

  const hourData = HOUR_BLOCKS.map(([label, from, to]) => {
    const value = summary.byHour.slice(from, to).reduce((n, v) => n + v, 0);
    return { label, value, caption: `${label}: ${value} paper open${value === 1 ? "" : "s"}` };
  });
  const busiestHour = hourData.reduce((a, b) => (b.value > a.value ? b : a), hourData[0]);

  const trend = challenge.history.slice(-14).map((d) => {
    const scored = d.graded > 0;
    const value = scored ? Math.round((d.correct / d.graded) * 100) : d.answers.length > 0 ? Math.round((d.confident / d.answers.length) * 100) : 0;
    return {
      id: d.date,
      label: d.date.slice(8),
      value,
      caption: scored
        ? `${d.date}: ${d.correct}/${d.graded} marked right`
        : `${d.date}: said you could answer ${d.confident} of ${d.answers.length}`,
    };
  });

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatTile label="Papers completed" value={summary.completed} hint={`${summary.overall.percent}% of your subjects`} icon={<CheckCircle2 size={16} />} tone="accent" />
        <StatTile label="Papers opened" value={summary.viewed} hint={`${summary.opens} opens in total`} icon={<Eye size={16} />} />
        <StatTile label="Revisions done" value={summary.revised} hint={`across ${summary.revisedPapers} paper${summary.revisedPapers === 1 ? "" : "s"}`} icon={<RotateCcw size={16} />} />
        <StreakTiles summary={summary} />
      </div>

      <Card title="When you study">
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">By day of the week</p>
            <MiniBars data={weekdayData} unit=" papers" highlight={(d) => d.label === busiestWeekday.label && busiestWeekday.value > 0} />
            <p className="mt-2 text-xs text-gray-600">
              {busiestWeekday.value > 0 ? <>Your busiest day is <strong className="text-gray-900">{busiestWeekday.label}</strong>.</> : "Not enough activity yet to see a pattern."}
            </p>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">By time of day</p>
            <MiniBars data={hourData} highlight={(d) => d.label === busiestHour.label && busiestHour.value > 0} />
            <p className="mt-2 text-xs text-gray-600">
              {busiestHour.value > 0 ? <>You open most papers around <strong className="text-gray-900">{busiestHour.label}</strong>.</> : "Not enough activity yet to see a pattern."}
            </p>
          </div>
        </div>
      </Card>

      <Card title="Study activity">
        <ActivityCalendar weeks={calendarWeeks(summary.activity, 26, summary.now)} title="Study activity over the last 26 weeks" />
        <p className="mt-3 text-xs text-gray-600">
          {summary.streak.activeDays} study day{summary.streak.activeDays === 1 ? "" : "s"} recorded
          {summary.pacePerWeek !== null && <> · about <strong className="text-gray-900">{summary.pacePerWeek}</strong> paper{summary.pacePerWeek === 1 ? "" : "s"} completed per week</>}
          {summary.examInDays !== null && summary.examInDays >= 0 && <> · {summary.examInDays} day{summary.examInDays === 1 ? "" : "s"} to your exam</>}.
        </p>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Daily challenge" action={<Sparkles size={18} className="text-[#2f855a]" />}>
          {challenge.played === 0 ? (
            <EmptyState icon={<Sparkles size={22} />} title="No challenges finished yet" body="Finish a daily challenge and your record appears here." cta={{ href: "/student/challenge", label: "Today's challenge" }} />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <StatTile label="Finished" value={challenge.played} hint="days" />
                <StatTile label="Questions" value={challenge.answered} hint="answered" />
                <StatTile label="Marked right" value={challenge.graded > 0 ? `${challenge.correct}/${challenge.graded}` : "—"} hint={challenge.graded > 0 ? `${challenge.accuracy}% of marked` : "none auto-marked yet"} />
                <StatTile label="Could answer" value={challenge.confident} hint="your own rating" />
              </div>
              {trend.length > 1 && (
                <div className="mt-4 border-t border-gray-100 pt-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Last {trend.length} challenges</p>
                  <MiniBars data={trend} unit="%" height={72} />
                  <p className="mt-2 text-[11px] text-gray-500">
                    {challenge.graded > 0
                      ? "Percentage marked right, where an answer key was available; otherwise the share you said you could answer."
                      : "The share of questions you said you could answer. None of these had a published answer key, so nothing was marked for you."}
                  </p>
                </div>
              )}
            </>
          )}
        </Card>

        <Card title="Your library">
          <div className="grid grid-cols-2 gap-3">
            <StatTile label="Saved papers" value={summary.bookmarks} hint="bookmarked for later" icon={<BookMarked size={16} />} />
            <StatTile label="Notes written" value={summary.notes} hint="on your papers" icon={<NotebookPen size={16} />} />
          </div>
          <div className="mt-4 border-t border-gray-100 pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Strongest subjects</p>
            {summary.subjects.length === 0 ? (
              <p className="text-xs text-gray-500">Choose your subjects to see this.</p>
            ) : (
              <ul className="space-y-1.5">
                {[...summary.subjects].sort((a, b) => b.completed - a.completed).slice(0, 5).map((s) => (
                  <li key={s.subject} className="flex items-center justify-between gap-3 text-xs">
                    <span className="truncate font-medium text-gray-700">{subjectName(s.subject)}</span>
                    <span className="shrink-0 text-gray-500">{s.completed} completed · {s.percent}%</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <p className="text-center text-xs text-gray-400">
        These numbers come only from what you have done on this device. Nothing here is compared with other students.
      </p>
    </div>
  );
}
