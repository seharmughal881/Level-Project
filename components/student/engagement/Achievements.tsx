"use client";

// Personal achievement badges and the completed-paper milestone track.
//
// Every badge is earned from the student's own recorded activity, and a locked badge shows its
// real progress rather than a hint. There is deliberately nothing here about other students: no
// ranks, no leaderboard, no comparison — the only yardstick is their own record.
import Link from "next/link";
import { useMemo, useState } from "react";
import { Award, Flag, X } from "lucide-react";
import { GROUP_LABELS, MILESTONES, earnedBadges, milestoneTrack, nextBadges, type BadgeGroup, type BadgeState, type EngagementSummary } from "@/lib/engagement";
import { Card, EmptyState } from "../ui";
import { BadgeMedal, Meter, Nudge, SegmentedTabs, StatTile } from "./ui";

const GROUP_ORDER: BadgeGroup[] = ["milestone", "streak", "challenge", "goal", "breadth", "habit"];

const earnedOn = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" }) : null);

/** The full badge collection, grouped. */
export default function Achievements({ summary, badges }: { summary: EngagementSummary; badges: BadgeState[] }) {
  const [filter, setFilter] = useState<"all" | "earned" | "locked">("all");
  const earned = earnedBadges(badges);

  const groups = useMemo(() => {
    const shown = filter === "all" ? badges : filter === "earned" ? badges.filter((b) => b.earned) : badges.filter((b) => !b.earned);
    return GROUP_ORDER.map((group) => ({ group, items: shown.filter((b) => b.badge.group === group) })).filter((g) => g.items.length > 0);
  }, [badges, filter]);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="Badges earned" value={`${earned.length} / ${badges.length}`} hint="from your own activity" icon={<Award size={16} />} tone={earned.length > 0 ? "accent" : "plain"} />
        <StatTile label="Papers completed" value={summary.completed} hint="the milestone track below" />
        <StatTile label="Best streak" value={`${summary.streak.longest} d`} hint="longest run of study days" />
      </div>

      <MilestoneTrack summary={summary} />

      <Card
        title="Badges"
        action={<SegmentedTabs tabs={[{ id: "all", label: "All", count: badges.length }, { id: "earned", label: "Earned", count: earned.length }, { id: "locked", label: "Locked", count: badges.length - earned.length }]} active={filter} onChange={setFilter} />}
      >
        {groups.length === 0 ? (
          <EmptyState title={filter === "earned" ? "No badges yet" : "Nothing locked"} body={filter === "earned" ? "Complete a paper or finish a daily challenge and your first badge appears here." : undefined} />
        ) : (
          <div className="space-y-6">
            {groups.map(({ group, items }) => (
              <section key={group}>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-400">{GROUP_LABELS[group]}</h3>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((b) => <li key={b.badge.id}><BadgeCard state={b} /></li>)}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function BadgeCard({ state }: { state: BadgeState }) {
  const { badge, earned, value, target, percent } = state;
  const when = earnedOn(state.earnedAt);
  return (
    <div className={`flex h-full gap-3 rounded-xl border p-3 ${earned ? "border-[#BFE0CC] bg-[#F4FAF6]" : "border-gray-200 bg-white"}`}>
      <BadgeMedal icon={badge.icon} tier={badge.tier} earned={earned} size={44} />
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-semibold ${earned ? "text-gray-900" : "text-gray-700"}`}>{badge.title}</p>
        <p className="mt-0.5 text-xs leading-snug text-gray-500">{badge.description}</p>
        {earned ? (
          <p className="mt-1.5 text-[11px] font-medium text-[#2f855a]">Earned{when ? ` · ${when}` : ""}</p>
        ) : (
          <div className="mt-2">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
              <div className="h-full rounded-full bg-[#8CC9A6]" style={{ width: `${percent}%` }} />
            </div>
            <p className="mt-1 text-[11px] text-gray-500">{value} of {target}</p>
          </div>
        )}
      </div>
    </div>
  );
}

/** Completed-paper milestones as a track, with the next one called out. */
export function MilestoneTrack({ summary }: { summary: EngagementSummary }) {
  const track = milestoneTrack(summary.completed);
  return (
    <Card title="Paper milestones" action={<Flag size={18} className="text-[#2f855a]" />}>
      {summary.completed === 0 ? (
        <EmptyState
          icon={<Flag size={22} />}
          title="No papers completed yet"
          body="Press “Mark as completed” on a paper once you have solved it. The first milestone is one paper."
          cta={{ href: `/past-papers/${summary.profile.classId}`, label: "Find a paper" }}
        />
      ) : (
        <>
          <Meter
            value={track.completed}
            target={track.next ?? track.completed}
            label="Papers completed"
            caption={track.next === null ? "Every milestone reached. Remarkable." : `${track.toGo} more to reach ${track.next}.`}
          />
          <ol className="mt-4 flex items-center justify-between gap-1">
            {MILESTONES.map((m) => {
              const done = summary.completed >= m;
              const isNext = track.next === m;
              return (
                <li key={m} className="flex flex-1 flex-col items-center gap-1" title={`${m} papers${done ? " — reached" : ""}`}>
                  <span className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-bold ring-1 ${done ? "bg-[#2f855a] text-white ring-[#2f855a]" : isNext ? "bg-white text-[#2f855a] ring-[#2f855a]" : "bg-gray-50 text-gray-400 ring-gray-200"}`}>
                    {m}
                  </span>
                  {isNext && <span className="text-[10px] font-medium text-[#2f855a]">next</span>}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </Card>
  );
}

/**
 * A quiet, dismissible strip naming badges earned on this visit. Deliberately not a pop-up: it
 * does not interrupt, make noise or move, and it disappears when dismissed.
 */
export function NewBadgeNotice({ badges, onDismiss }: { badges: BadgeState[]; onDismiss: () => void }) {
  if (badges.length === 0) return null;
  return (
    <div role="status" className="flex items-start gap-3 rounded-xl border border-[#BFE0CC] bg-[#F4FAF6] p-3">
      <BadgeMedal icon={badges[0].badge.icon} tier={badges[0].badge.tier} earned size={36} />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-gray-900">
          {badges.length === 1 ? `New badge: ${badges[0].badge.title}` : `${badges.length} new badges`}
        </p>
        <p className="mt-0.5 text-xs text-gray-600">
          {badges.length === 1 ? badges[0].badge.description : badges.map((b) => b.badge.title).join(" · ")}{" "}
          <Link href="/student/achievements" className="font-medium text-[#2f855a] underline underline-offset-2">See all badges</Link>
        </p>
      </div>
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="shrink-0 rounded-md p-1 text-gray-400 hover:bg-white hover:text-gray-700">
        <X size={16} />
      </button>
    </div>
  );
}

/** The two or three badges the student is closest to. */
export function NextBadges({ badges }: { badges: BadgeState[] }) {
  const next = nextBadges(badges, 3);
  if (next.length === 0) return null;
  return (
    <Card title="Closest badges">
      <ul className="space-y-3">
        {next.map((b) => (
          <li key={b.badge.id} className="flex items-center gap-3">
            <BadgeMedal icon={b.badge.icon} tier={b.badge.tier} earned={false} size={34} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-gray-800">{b.badge.title}</p>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full bg-[#8CC9A6]" style={{ width: `${b.percent}%` }} />
              </div>
            </div>
            <span className="shrink-0 text-xs font-medium text-gray-500">{b.value}/{b.target}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3"><Nudge>These come from what you have already done — nothing is unlocked by spending.</Nudge></div>
    </Card>
  );
}
