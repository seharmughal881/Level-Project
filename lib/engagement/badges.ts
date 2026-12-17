// Personal achievement badges and completed-paper milestones.
//
// Three rules hold for every badge in this catalogue, and the shape of the code enforces them:
//
//   1. A badge is earned only by activity the student genuinely recorded. Every badge is defined
//      as `value >= target` over the engagement summary, so there is no way to award one without
//      a real number behind it.
//   2. A locked badge shows its real progress, never a teaser. The same function supplies both.
//   3. Nothing here compares one student with another. There are no ranks and no leaderboard —
//      the only yardstick is the student's own record.
//
// Badges are awarded once and kept (lib/data: Award), so deleting a paper from the history does
// not silently take a badge back; the date it was earned stays put.
import type { EngagementSummary } from "./summary";

export type BadgeGroup = "milestone" | "streak" | "challenge" | "goal" | "breadth" | "habit";

export interface BadgeDef {
  id: string;
  title: string;
  /** What earns it, in the student's words. */
  description: string;
  group: BadgeGroup;
  /** 1 easiest → 4 hardest, used only for ordering and colour. */
  tier: 1 | 2 | 3 | 4;
  /** lucide-react icon name, resolved in the UI. */
  icon: string;
  /** Genuine progress toward the badge. */
  progress: (s: EngagementSummary) => { value: number; target: number };
}

const at = (target: number, value: (s: EngagementSummary) => number) => (s: EngagementSummary) => ({ value: value(s), target });

/** Completed-paper milestones. These double as the milestone track on the progress page. */
export const MILESTONES = [1, 5, 10, 25, 50, 100, 250] as const;

const MILESTONE_BADGES: BadgeDef[] = [
  { id: "papers-1", title: "First paper done", description: "Mark your first past paper as completed.", group: "milestone", tier: 1, icon: "Flag" },
  { id: "papers-5", title: "Five down", description: "Complete 5 past papers.", group: "milestone", tier: 1, icon: "Files" },
  { id: "papers-10", title: "Double figures", description: "Complete 10 past papers.", group: "milestone", tier: 2, icon: "Layers" },
  { id: "papers-25", title: "Twenty-five up", description: "Complete 25 past papers.", group: "milestone", tier: 2, icon: "LibraryBig" },
  { id: "papers-50", title: "Half century", description: "Complete 50 past papers.", group: "milestone", tier: 3, icon: "Medal" },
  { id: "papers-100", title: "Century", description: "Complete 100 past papers.", group: "milestone", tier: 4, icon: "Trophy" },
  { id: "papers-250", title: "Double century", description: "Complete 250 past papers.", group: "milestone", tier: 4, icon: "Crown" },
].map((b, i) => ({ ...b, progress: at(MILESTONES[i], (s) => s.completed) } as BadgeDef));

const STREAK_BADGES: BadgeDef[] = [
  { id: "streak-3", title: "Three in a row", description: "Study on 3 days in a row.", group: "streak", tier: 1, icon: "Flame", progress: at(3, (s) => s.streak.longest) },
  { id: "streak-7", title: "A full week", description: "Study on 7 days in a row.", group: "streak", tier: 2, icon: "Flame", progress: at(7, (s) => s.streak.longest) },
  { id: "streak-14", title: "Fortnight focus", description: "Study on 14 days in a row.", group: "streak", tier: 3, icon: "Flame", progress: at(14, (s) => s.streak.longest) },
  { id: "streak-30", title: "A month of momentum", description: "Study on 30 days in a row.", group: "streak", tier: 4, icon: "Flame", progress: at(30, (s) => s.streak.longest) },
  { id: "days-50", title: "Fifty study days", description: "Study on 50 different days, in a row or not.", group: "streak", tier: 3, icon: "CalendarCheck", progress: at(50, (s) => s.streak.activeDays) },
];

const CHALLENGE_BADGES: BadgeDef[] = [
  { id: "challenge-1", title: "Took the challenge", description: "Finish your first daily question challenge.", group: "challenge", tier: 1, icon: "Sparkles", progress: at(1, (s) => s.challenge.played) },
  { id: "challenge-7", title: "Seven challenges", description: "Finish 7 daily challenges.", group: "challenge", tier: 2, icon: "ListChecks", progress: at(7, (s) => s.challenge.played) },
  { id: "challenge-30", title: "Thirty challenges", description: "Finish 30 daily challenges.", group: "challenge", tier: 3, icon: "ListChecks", progress: at(30, (s) => s.challenge.played) },
  { id: "challenge-streak-7", title: "A week of questions", description: "Finish the daily challenge 7 days running.", group: "challenge", tier: 3, icon: "CalendarRange", progress: at(7, (s) => s.challenge.streak) },
  { id: "challenge-confident-50", title: "Fifty answered", description: "Say you could answer 50 questions in the daily challenge.", group: "challenge", tier: 3, icon: "BrainCircuit", progress: at(50, (s) => s.challenge.confident) },
  { id: "challenge-perfect-5", title: "Five clean sheets", description: "Get every marked question right in 5 daily challenges.", group: "challenge", tier: 4, icon: "Target", progress: at(5, (s) => s.challenge.perfect) },
];

const GOAL_BADGES: BadgeDef[] = [
  { id: "week-1", title: "On target", description: "Hit your weekly study goal once.", group: "goal", tier: 1, icon: "CircleCheck", progress: at(1, (s) => s.weeksMet) },
  { id: "week-4", title: "Four weeks clear", description: "Hit your weekly goal in 4 weeks.", group: "goal", tier: 2, icon: "CalendarCheck2", progress: at(4, (s) => s.weeksMet) },
  { id: "week-12", title: "A term of targets", description: "Hit your weekly goal in 12 weeks.", group: "goal", tier: 4, icon: "Award", progress: at(12, (s) => s.weeksMet) },
  { id: "week-streak-4", title: "Four in a row", description: "Hit your weekly goal 4 weeks running.", group: "goal", tier: 3, icon: "TrendingUp", progress: at(4, (s) => s.weekStreak) },
];

const BREADTH_BADGES: BadgeDef[] = [
  { id: "subjects-3", title: "Three subjects started", description: "Open a paper in 3 of your subjects.", group: "breadth", tier: 1, icon: "BookOpen", progress: at(3, (s) => s.subjectsStarted) },
  {
    id: "subjects-all",
    title: "Every subject started",
    description: "Open at least one paper in every subject you are preparing.",
    group: "breadth",
    tier: 2,
    icon: "BookOpenCheck",
    // Target is the student's own subject count, so this means what it says for everyone.
    progress: (s) => ({ value: s.subjectsStarted, target: Math.max(1, s.profile.subjects.length) }),
  },
  { id: "subject-half", title: "Halfway in a subject", description: "Complete half the papers in any one subject.", group: "breadth", tier: 3, icon: "PieChart", progress: at(50, (s) => Math.max(0, ...s.subjects.map((x) => x.percent))) },
  { id: "subject-done", title: "Subject finished", description: "Complete every paper in one of your subjects.", group: "breadth", tier: 4, icon: "CheckCheck", progress: at(1, (s) => s.subjectsFinished) },
];

const HABIT_BADGES: BadgeDef[] = [
  { id: "revise-10", title: "Revisited ten", description: "Revise 10 papers you had already completed.", group: "habit", tier: 2, icon: "RotateCcw", progress: at(10, (s) => s.revised) },
  // Earned only by having actually revised something and left nothing outstanding. The old test
  // was "completed a paper and nothing is due", which is true the day after a first completion —
  // before any paper has reached its revision date — so it awarded work that had not been done.
  { id: "revise-all-due", title: "Nothing overdue", description: "Revise your papers and leave nothing past its revision date.", group: "habit", tier: 3, icon: "CalendarX2", progress: (s) => ({ value: s.revised > 0 && s.due.length === 0 ? 1 : 0, target: 1 }) },
  { id: "notes-5", title: "Note taker", description: "Write notes on 5 papers.", group: "habit", tier: 2, icon: "NotebookPen", progress: at(5, (s) => s.notes) },
  { id: "saved-10", title: "Well stocked", description: "Save 10 papers for later.", group: "habit", tier: 1, icon: "BookMarked", progress: at(10, (s) => s.bookmarks) },
];

export const BADGES: BadgeDef[] = [...MILESTONE_BADGES, ...STREAK_BADGES, ...CHALLENGE_BADGES, ...GOAL_BADGES, ...BREADTH_BADGES, ...HABIT_BADGES];

export const BADGE_BY_ID = new Map(BADGES.map((b) => [b.id, b]));

export const GROUP_LABELS: Record<BadgeGroup, string> = {
  milestone: "Paper milestones",
  streak: "Learning streak",
  challenge: "Daily challenge",
  goal: "Weekly goals",
  breadth: "Across your subjects",
  habit: "Study habits",
};

export interface BadgeState {
  badge: BadgeDef;
  value: number;
  target: number;
  earned: boolean;
  /** 0–100 toward the target. */
  percent: number;
  /** When it was recorded, if it has been. */
  earnedAt?: string;
  /** Earned in this session's data but not yet written to storage. */
  isNew: boolean;
}

/** Evaluate every badge against the summary. */
export function evaluateBadges(s: EngagementSummary): BadgeState[] {
  return BADGES.map((badge) => {
    const { value, target } = badge.progress(s);
    const earned = target > 0 && value >= target;
    const earnedAt = s.awardedAt.get(badge.id);
    return {
      badge,
      value,
      target,
      earned,
      percent: target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0,
      earnedAt,
      isNew: earned && !s.awarded.has(badge.id),
    };
  });
}

/** Ids that have been earned but are not yet recorded — what to hand to repo.awards.grant. */
export const unrecordedBadgeIds = (states: readonly BadgeState[]): string[] => states.filter((b) => b.isNew).map((b) => b.badge.id);

export const earnedBadges = (states: readonly BadgeState[]): BadgeState[] => states.filter((b) => b.earned);

/** Locked badges the student is closest to, so the UI can show a realistic next step. */
export const nextBadges = (states: readonly BadgeState[], limit = 3): BadgeState[] =>
  states
    .filter((b) => !b.earned && b.value > 0)
    .sort((a, b) => b.percent - a.percent || a.badge.tier - b.badge.tier)
    .slice(0, limit);

export interface MilestoneTrack {
  completed: number;
  /** Milestones reached so far. */
  reached: number[];
  next: number | null;
  /** Papers still to go before the next milestone; null once they are all reached. */
  toGo: number | null;
  /** Progress from the previous milestone to the next, 0–100. */
  percent: number;
}

/** The completed-paper milestone track: where the student is between one milestone and the next. */
export function milestoneTrack(completed: number): MilestoneTrack {
  const reached = MILESTONES.filter((m) => completed >= m);
  const next = MILESTONES.find((m) => completed < m) ?? null;
  const prev = reached.length ? reached[reached.length - 1] : 0;
  return {
    completed,
    reached: [...reached],
    next,
    toGo: next === null ? null : next - completed,
    percent: next === null ? 100 : Math.round(((completed - prev) / (next - prev)) * 100),
  };
}
