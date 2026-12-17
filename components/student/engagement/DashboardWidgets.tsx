"use client";

// The engagement widgets on the main student dashboard: a badge earned on this visit, the question
// of the day, this week's goal, the streak and anything due for revision.
//
// It keeps the dashboard calm on purpose. Each widget is a card the student can ignore, there is
// no pop-up and nothing animates on arrival; the only thing that ever appears unasked is one
// dismissible line when a badge has genuinely been earned.
import { useState } from "react";
import { useEngagement } from "@/lib/engagement";
import type { StudentProfile } from "@/lib/data";
import { Skeleton } from "../ui";
import { NewBadgeNotice } from "./Achievements";
import DailyChallenge from "./DailyChallenge";
import RevisionReminders from "./RevisionReminders";
import StreakCard from "./StreakCard";
import WeeklyGoal from "./WeeklyGoal";

export default function DashboardWidgets({ profile }: { profile: StudentProfile }) {
  const { summary, newlyEarned, loading, error } = useEngagement(profile);
  const [dismissed, setDismissed] = useState(false);

  // The dashboard already works without this strip, so a storage problem here stays quiet rather
  // than covering the page in an error the student cannot act on.
  if (error) return null;
  if (loading || !summary) {
    return (
      <div className="grid gap-6 lg:grid-cols-3" aria-busy="true">
        <Skeleton className="h-44" /><Skeleton className="h-44" /><Skeleton className="h-44" />
      </div>
    );
  }

  const showDue = summary.profile.revisionReminders !== false && (summary.due.length > 0 || summary.cold.length > 0);

  return (
    <div className="space-y-6">
      {!dismissed && <NewBadgeNotice badges={newlyEarned} onDismiss={() => setDismissed(true)} />}

      <div className="grid gap-6 lg:grid-cols-3">
        <DailyChallenge profile={profile} compact />
        <WeeklyGoal summary={summary} showHistory={false} />
        <StreakCard summary={summary} showCalendar={false} />
      </div>

      {showDue && <RevisionReminders summary={summary} limit={3} />}
    </div>
  );
}
