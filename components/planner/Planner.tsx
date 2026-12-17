"use client";

// The planner: one StudyPlan per student, its syllabus, and the schedule generated from it.
// Reads everything through the repository and recomputes with lib/planner on each render, so the
// stored rows stay the single source of truth.
import { useCallback, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, CheckCircle2, ListChecks, Repeat, Settings2, TrendingUp, Wand2 } from "lucide-react";
import { getRepo, useRepoQuery, type StudentProfile, type StudyChapter, type StudyPlan, type StudySession, type StudyTask, type StudyTopic } from "@/lib/data";
import { overview, type PlannerData } from "@/lib/planner";
import { ErrorState, Skeleton } from "@/components/student/ui";
import { plannerActions } from "./actions";
import PlannerSetup from "./PlannerSetup";
import PlannerToday from "./PlannerToday";
import PlannerCalendar from "./PlannerCalendar";
import PlannerSyllabus from "./PlannerSyllabus";
import PlannerRevision from "./PlannerRevision";
import PlannerProgress from "./PlannerProgress";
import PlannerSettings from "./PlannerSettings";
import { Btn, rebuildMessage } from "./parts";
import { PLANNER_VIEWS, type PlannerView } from "./types";

const TABS: { id: PlannerView; label: string; icon: typeof CalendarDays }[] = [
  { id: "today", label: "Today", icon: CheckCircle2 },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "syllabus", label: "Syllabus", icon: ListChecks },
  { id: "revision", label: "Revision", icon: Repeat },
  { id: "progress", label: "Progress", icon: TrendingUp },
  { id: "settings", label: "Plan", icon: Settings2 },
];

interface Loaded { plan: StudyPlan | null; chapters: StudyChapter[]; topics: StudyTopic[]; tasks: StudyTask[]; sessions: StudySession[] }

export default function Planner({ profile }: { profile: StudentProfile }) {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get("view");
  const view: PlannerView = (PLANNER_VIEWS as readonly string[]).includes(raw ?? "") ? (raw as PlannerView) : "today";
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, loading, error, reload } = useRepoQuery<Loaded>(async (repo) => {
    const plans = await repo.plans.list();
    // One active plan per student; the newest wins if an older device left more than one behind.
    const plan = plans.filter((p) => !p.userId || p.userId === profile.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
    if (!plan) return { plan: null, chapters: [], topics: [], tasks: [], sessions: [] };
    const [chapters, topics, tasks, sessions] = await Promise.all([
      repo.plans.chapters(plan.id), repo.plans.topics(plan.id), repo.plans.tasks(plan.id), repo.plans.sessions(plan.id),
    ]);
    return { plan, chapters, topics, tasks, sessions };
  }, [profile.id]);

  const go = useCallback((next: PlannerView) => {
    router.replace(`/student/planner${next === "today" ? "" : `?view=${next}`}`, { scroll: false });
  }, [router]);

  const notify = useCallback((text: string) => {
    setMessage(text);
    window.setTimeout(() => setMessage((m) => (m === text ? null : m)), 4000);
  }, []);

  /** Run a write, keep the UI honest about failures, and show one confirmation. */
  const run = useCallback((work: () => Promise<unknown>, text?: string) => {
    setBusy(true);
    work()
      .then(() => { if (text) notify(text); })
      .catch((e: unknown) => notify(e instanceof Error ? e.message : "Something went wrong. Your data was not changed."))
      .finally(() => setBusy(false));
  }, [notify]);

  const plan = data?.plan ?? null;
  const planner: PlannerData | null = useMemo(
    () => (plan && data ? { plan, chapters: data.chapters, topics: data.topics, tasks: data.tasks, sessions: data.sessions } : null),
    [plan, data],
  );
  const actions = useMemo(() => (planner ? plannerActions(getRepo(), planner) : null), [planner]);
  const summary = useMemo(() => (planner ? overview(planner) : null), [planner]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !data) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-12 w-full" />
        <div className="grid gap-4 sm:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (!plan || !planner || !actions || !summary) return <PlannerSetup profile={profile} />;

  const props = { profile, data: planner, actions, go, notify, busy, run };
  const pendingToday = summary.todayTasks.filter((t) => !t.done && !t.skipped).length + summary.overdue.length;
  const counts: Partial<Record<PlannerView, number>> = { today: pendingToday, revision: summary.dueRevisions.length };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-1 gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-white p-1">
          {TABS.map((t) => {
            const active = view === t.id;
            const n = counts[t.id];
            return (
              <button key={t.id} type="button" onClick={() => go(t.id)} aria-pressed={active}
                className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${active ? "bg-[#E8F3EA] text-[#2f855a]" : "text-gray-700 hover:bg-gray-50"}`}>
                <t.icon size={16} /> {t.label}
                {!!n && <span className="rounded-full bg-[#2f855a] px-1.5 text-[11px] font-bold text-white">{n}</span>}
              </button>
            );
          })}
        </div>
        <Btn tone="primary" onClick={() => run(async () => {
          notify(rebuildMessage(await actions.rebuild()));
        })} disabled={busy} className="px-3.5 py-2">
          <Wand2 size={16} /> Rebuild plan
        </Btn>
      </div>

      {message && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900">{message}</p>
      )}

      {view === "today" ? <PlannerToday {...props} />
        : view === "calendar" ? <PlannerCalendar {...props} />
        : view === "syllabus" ? <PlannerSyllabus {...props} />
        : view === "revision" ? <PlannerRevision {...props} />
        : view === "progress" ? <PlannerProgress {...props} />
        : <PlannerSettings {...props} />}
    </div>
  );
}
