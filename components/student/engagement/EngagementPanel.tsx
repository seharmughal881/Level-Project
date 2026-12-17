"use client";

// One client entry point for the engagement pages. It loads the student's records once through
// useEngagement and hands the summary to whichever panel the route asked for, so loading, error
// and empty handling live in a single place.
import { useRouter, useSearchParams } from "next/navigation";
import { useEngagement, type EngagementSummary } from "@/lib/engagement";
import type { BadgeState } from "@/lib/engagement";
import type { StudentProfile } from "@/lib/data";
import { ErrorState, Skeleton } from "../ui";
import Achievements, { MilestoneTrack, NextBadges } from "./Achievements";
import LearningStats from "./LearningStats";
import RevisionReminders from "./RevisionReminders";
import StreakCard from "./StreakCard";
import SubjectProgressPanel from "./SubjectProgressPanel";
import WeeklyGoal from "./WeeklyGoal";
import { SegmentedTabs } from "./ui";

export type EngagementView = "progress" | "achievements" | "stats";

const PROGRESS_TABS = ["subjects", "goals", "revision"] as const;
type ProgressTab = (typeof PROGRESS_TABS)[number];

export default function EngagementPanel({ profile, view }: { profile: StudentProfile; view: EngagementView }) {
  const { summary, badges, loading, error, reload } = useEngagement(profile);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !summary) {
    return (
      <div className="space-y-5" aria-busy="true">
        <div className="grid gap-4 sm:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>
        <Skeleton className="h-56" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (view === "achievements") return <Achievements summary={summary} badges={badges} />;
  if (view === "stats") return <LearningStats summary={summary} />;
  return <Progress summary={summary} badges={badges} />;
}

function Progress({ summary, badges }: { summary: EngagementSummary; badges: BadgeState[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const requested = params.get("tab");
  const tab = (PROGRESS_TABS.includes(requested as ProgressTab) ? requested : "subjects") as ProgressTab;

  return (
    <div className="space-y-5">
      <SegmentedTabs
        tabs={[
          { id: "subjects", label: "Subjects" },
          { id: "goals", label: "Goals & streak" },
          { id: "revision", label: "Revision", count: summary.due.length || undefined },
        ]}
        active={tab}
        onChange={(id) => router.replace(`/student/progress?tab=${id}`, { scroll: false })}
      />

      {tab === "subjects" && <SubjectProgressPanel summary={summary} />}

      {tab === "goals" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <WeeklyGoal summary={summary} />
          <StreakCard summary={summary} />
          <div className="lg:col-span-2"><MilestoneTrack summary={summary} /></div>
          <div className="lg:col-span-2"><NextBadges badges={badges} /></div>
        </div>
      )}

      {tab === "revision" && <RevisionReminders summary={summary} limit={25} />}
    </div>
  );
}
