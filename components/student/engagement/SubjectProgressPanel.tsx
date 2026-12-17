"use client";

// Subject completion progress: for each subject the student is preparing, how much of the archive
// they have actually completed, what they have opened, and what is left.
import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import type { EngagementSummary } from "@/lib/engagement";
import { getSubject } from "@/lib/papers/taxonomy";
import { Card, EmptyState } from "../ui";
import { StatTile } from "./ui";

export default function SubjectProgressPanel({ summary }: { summary: EngagementSummary }) {
  const { profile, subjects, overall } = summary;
  const subjectName = (slug: string) => (profile.classId && getSubject(profile.classId, slug)?.name) || slug;
  const ordered = [...subjects].sort((a, b) => b.percent - a.percent || a.subject.localeCompare(b.subject));

  if (subjects.length === 0) {
    return (
      <Card title="Subject progress">
        <EmptyState title="No subjects chosen" body="Pick the subjects you are preparing and your progress in each one appears here." cta={{ href: "/student/settings", label: "Choose subjects" }} />
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-4">
        <StatTile label="Overall" value={`${overall.percent}%`} hint={`${overall.completed} of ${overall.total} papers`} tone="accent" />
        <StatTile label="Subjects started" value={`${summary.subjectsStarted} / ${subjects.length}`} hint="at least one paper opened" />
        <StatTile label="Subjects finished" value={summary.subjectsFinished} hint="every paper completed" />
        <StatTile label="Papers left" value={Math.max(0, overall.total - overall.completed)} hint={summary.weeksToFinish ? `about ${summary.weeksToFinish} weeks at your pace` : "complete a few to see a pace"} />
      </div>

      <Card title="By subject" action={<Link href="/student/settings" className="text-xs font-medium text-[#2f855a] hover:underline">Edit subjects</Link>}>
        <ul className="divide-y divide-gray-100">
          {ordered.map((s) => {
            const left = Math.max(0, s.total - s.completed);
            return (
              <li key={s.subject} className="py-3.5 first:pt-0 last:pb-0">
                <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <Link href={`/past-papers/${profile.classId}/${s.subject}`} className="text-sm font-semibold text-gray-900 hover:text-[#2f855a]">
                    {subjectName(s.subject)}
                  </Link>
                  <span className="text-xs text-gray-500">
                    <strong className="text-gray-800">{s.percent}%</strong> · {s.completed} completed · {s.viewed} opened · {left} left
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
                  <div
                    className={`h-full rounded-full transition-[width] duration-700 motion-reduce:transition-none ${s.percent >= 70 ? "bg-[#2f855a]" : s.percent >= 30 ? "bg-[#58A87D]" : "bg-[#8CC9A6]"}`}
                    style={{ width: `${s.percent}%` }}
                    role="meter"
                    aria-valuenow={s.percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${subjectName(s.subject)} completed`}
                  />
                </div>
                {s.total === 0 && <p className="mt-1 text-[11px] text-gray-400">No papers in the archive for this subject and board yet.</p>}
              </li>
            );
          })}
        </ul>
      </Card>

      {summary.subjectsStarted < subjects.length && (
        <Card title="Not started yet" action={<BookOpen size={18} className="text-[#2f855a]" />}>
          <ul className="flex flex-wrap gap-2">
            {ordered.filter((s) => s.viewed === 0 && s.completed === 0).map((s) => (
              <li key={s.subject}>
                <Link href={`/past-papers/${profile.classId}/${s.subject}`} className="inline-flex items-center gap-1 rounded-full border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:border-[#2f855a] hover:text-[#2f855a]">
                  {subjectName(s.subject)} <ArrowRight size={12} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
