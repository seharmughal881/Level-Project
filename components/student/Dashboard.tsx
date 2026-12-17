"use client";

import Link from "next/link";
import { ArrowRight, BookMarked, BookOpen, CalendarClock, CheckCircle2, Eye, Flame, Play, Sparkles, Target } from "lucide-react";
import { useRepoQuery, type StudentProfile } from "@/lib/data";
import { daysUntil, overallProgress, recent, resumable, scopeOf, streak, studiedOn, subjectProgress, today, upNext, type IndexRow } from "@/lib/data/metrics";
import { loadIndex } from "@/lib/papers/search";
import { viewerPath } from "@/lib/papers/model";
import { getBoard, getSubject, CLASSES } from "@/lib/papers/taxonomy";
import { Bar, Card, EmptyState, ErrorState, PaperLink, ProgressRing, Skeleton, fmtWhen } from "./ui";
import DashboardWidgets from "./engagement/DashboardWidgets";

export default function Dashboard({ profile }: { profile: StudentProfile }) {
  const { data, loading, error, reload } = useRepoQuery(async (repo) => {
    const [views, completions, bookmarks, index] = await Promise.all([repo.views.list(), repo.completions.list(), repo.bookmarks.list(), loadIndex() as Promise<IndexRow[]>]);
    return { views, completions, bookmarks, index };
  }, [profile.id]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !data) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-44 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        <div className="grid gap-6 lg:grid-cols-3"><Skeleton className="h-64" /><Skeleton className="h-64 lg:col-span-2" /></div>
      </div>
    );
  }

  const { views, completions, bookmarks, index } = data;
  const cls = CLASSES.find((c) => c.id === profile.classId);
  const board = profile.board ? getBoard(profile.board) : undefined;
  const scope = scopeOf(index, profile);
  const overall = overallProgress(scope, completions);
  const perSubject = subjectProgress(scope, views, completions, profile.subjects).sort((a, b) => a.percent - b.percent);
  const todayKeys = studiedOn(today(), views, completions);
  const dayStreak = streak(views, completions);
  const examIn = daysUntil(profile.examDate);
  const resumeList = resumable(views, completions, 4);
  const nextList = upNext(scope, views, completions, profile.subjects, 1).slice(0, 4);
  const recentList = recent(views, 6);
  const savedList = [...bookmarks].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
  const targetPct = Math.min(100, Math.round((todayKeys.size / profile.dailyTarget) * 100));
  const firstName = profile.name.trim().split(/\s+/)[0] || "there";
  const subjectName = (slug: string) => (profile.classId && getSubject(profile.classId, slug)?.name) || slug;
  const noActivity = views.length === 0 && completions.length === 0;

  return (
    <div className="space-y-6">
      {/* hero */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#2f855a] via-emerald-600 to-teal-600 p-6 text-white shadow-md sm:p-8">
        <div className="relative z-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm text-emerald-100">Assalam-o-Alaikum,</p>
            <h1 className="text-2xl font-bold sm:text-3xl">{firstName} 👋</h1>
            <div className="mt-3 flex flex-wrap gap-2 text-xs font-medium">
              {cls && <span className="rounded-full bg-white/15 px-3 py-1">{cls.label} · {cls.title}</span>}
              <span className="rounded-full bg-white/15 px-3 py-1">{board ? board.short : "All Punjab boards"}</span>
              <span className="rounded-full bg-white/15 px-3 py-1">{profile.subjects.length} subject{profile.subjects.length === 1 ? "" : "s"}</span>
            </div>
          </div>
          <div className="rounded-xl bg-white/10 px-5 py-4 backdrop-blur-sm md:text-right">
            {examIn === null ? (
              <>
                <p className="flex items-center gap-2 text-sm text-emerald-50 md:justify-end"><CalendarClock size={16} /> Exam countdown</p>
                <Link href="/student/settings" className="mt-1 inline-flex items-center gap-1 text-sm font-semibold underline-offset-2 hover:underline">Set your exam date <ArrowRight size={14} /></Link>
              </>
            ) : examIn < 0 ? (
              <>
                <p className="text-sm text-emerald-50">Your exam date has passed</p>
                <Link href="/student/settings" className="mt-1 inline-flex items-center gap-1 text-sm font-semibold underline-offset-2 hover:underline">Update it <ArrowRight size={14} /></Link>
              </>
            ) : (
              <>
                <p className="flex items-center gap-2 text-sm text-emerald-50 md:justify-end"><CalendarClock size={16} /> Exam in</p>
                <p className="text-4xl font-black leading-tight">{examIn}<span className="ml-1 text-base font-semibold text-emerald-100">day{examIn === 1 ? "" : "s"}</span></p>
                <p className="text-xs text-emerald-100">{new Date(profile.examDate! + "T00:00:00").toLocaleDateString("en-PK", { weekday: "short", day: "numeric", month: "long", year: "numeric" })}</p>
              </>
            )}
          </div>
        </div>
        <Sparkles className="absolute -right-6 -top-6 h-40 w-40 text-white/10" aria-hidden />
      </section>

      {/* stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<Eye size={18} />} label="Papers viewed" value={views.length} hint={views.length ? `${views.reduce((n, v) => n + v.count, 0)} total opens` : "Open any past paper"} />
        <Stat icon={<CheckCircle2 size={18} />} label="Papers completed" value={completions.length} hint={completions.length ? `${overall.completed} in your subjects` : "Mark papers as completed"} tone="emerald" />
        <Stat icon={<BookMarked size={18} />} label="Saved papers" value={bookmarks.length} hint="Bookmarked for later" tone="amber" />
        <Stat icon={<Flame size={18} />} label="Day streak" value={dayStreak} hint={dayStreak ? "Keep it going" : "Study today to start"} tone="orange" />
      </div>

      <DashboardWidgets profile={profile} />

      {noActivity && (
        <EmptyState icon={<BookOpen size={22} />} title="No activity yet" body="Open a past paper from your class and it will show up here. Mark it completed when you have solved it." cta={{ href: `/past-papers/${profile.classId}`, label: `Browse ${cls?.label} papers` }} />
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* overall + target */}
        <div className="space-y-6">
          <Card title="Preparation progress">
            {scope.length === 0 ? (
              <EmptyState title="No subjects in scope" body="Choose the subjects you are preparing to see progress." cta={{ href: "/student/settings", label: "Choose subjects" }} />
            ) : (
              <div className="flex flex-col items-center text-center">
                <ProgressRing percent={overall.percent} label="completed" />
                <p className="mt-3 text-sm text-gray-600"><strong className="text-gray-900">{overall.completed}</strong> of <strong className="text-gray-900">{overall.total}</strong> papers completed</p>
                <p className="mt-1 text-xs text-gray-500">{cls?.label} · {board ? board.short : "all boards"} · {profile.subjects.length} subject{profile.subjects.length === 1 ? "" : "s"}</p>
              </div>
            )}
          </Card>

          <Card title="Today's target" action={<Target size={18} className="text-[#2f855a]" />}>
            <div className="flex items-end justify-between">
              <p className="text-3xl font-black text-gray-900">{todayKeys.size}<span className="text-base font-semibold text-gray-400"> / {profile.dailyTarget}</span></p>
              <p className="text-xs font-medium text-gray-500">papers today</p>
            </div>
            <div className="mt-3"><Bar percent={targetPct} tone={targetPct >= 100 ? "emerald" : "amber"} /></div>
            <p className="mt-2 text-xs text-gray-600">
              {targetPct >= 100 ? "Target done. Shabash! Anything more is a bonus." : todayKeys.size === 0 ? `Study ${profile.dailyTarget} past paper${profile.dailyTarget === 1 ? "" : "s"} today to stay on track.` : `${profile.dailyTarget - todayKeys.size} more to reach today's target.`}
            </p>
            <Link href="/student/settings" className="mt-3 inline-block text-xs font-medium text-[#2f855a] hover:underline">Change target</Link>
          </Card>
        </div>

        {/* subjects + continue */}
        <div className="space-y-6 lg:col-span-2">
          <Card title="Subject-wise progress" action={<Link href="/student/settings" className="text-xs font-medium text-[#2f855a] hover:underline">Edit subjects</Link>}>
            {perSubject.length === 0 ? (
              <EmptyState title="No subjects selected" cta={{ href: "/student/settings", label: "Choose subjects" }} />
            ) : (
              <ul className="space-y-4">
                {perSubject.map((s) => (
                  <li key={s.subject}>
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                      <Link href={`/past-papers/${profile.classId}/${s.subject}`} className="font-semibold text-gray-900 hover:text-[#2f855a]">{subjectName(s.subject)}</Link>
                      <span className="text-xs text-gray-500">{s.completed}/{s.total} done · {s.viewed} viewed · <strong className="text-gray-800">{s.percent}%</strong></span>
                    </div>
                    <Bar percent={s.percent} tone={s.percent >= 70 ? "emerald" : s.percent >= 30 ? "sky" : "amber"} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Continue learning" action={<Play size={18} className="text-[#2f855a]" />}>
            {resumeList.length === 0 && nextList.length === 0 ? (
              <EmptyState title="Nothing to continue yet" body="Papers you open but have not completed will appear here, along with the next paper to try in each subject." cta={{ href: `/past-papers/${profile.classId}`, label: "Find a paper" }} />
            ) : (
              <div className="grid gap-5 md:grid-cols-2">
                {resumeList.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Pick up where you left off</p>
                    <ul className="space-y-3">
                      {resumeList.map((v) => <li key={v.paperKey}><PaperLink paperKey={v.paperKey} meta={`Opened ${fmtWhen(v.lastViewedAt)} · not completed`} /></li>)}
                    </ul>
                  </div>
                )}
                {nextList.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Up next in your subjects</p>
                    <ul className="space-y-3">
                      {nextList.map((p) => (
                        <li key={p.key}>
                          <PaperLink paperKey={p.key} meta={`Newest ${subjectName(p.subject)} paper you have not opened`} right={
                            <Link href={viewerPath(p)} className="shrink-0 rounded-md bg-[#2f855a] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#276749]">Start</Link>
                          } />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Recently viewed" action={<Link href="/student/library?tab=recent" className="text-xs font-medium text-[#2f855a] hover:underline">View all</Link>}>
          {recentList.length === 0 ? <EmptyState title="No papers viewed yet" cta={{ href: `/past-papers/${profile.classId}`, label: "Browse papers" }} /> : (
            <ul className="divide-y divide-gray-100">
              {recentList.map((v) => <li key={v.paperKey} className="py-2.5 first:pt-0 last:pb-0"><PaperLink paperKey={v.paperKey} meta={`${fmtWhen(v.lastViewedAt)} · opened ${v.count}×`} right={completions.some((c) => c.paperKey === v.paperKey) ? <CheckCircle2 size={18} className="shrink-0 text-emerald-600" aria-label="Completed" /> : undefined} /></li>)}
            </ul>
          )}
        </Card>
        <Card title="Saved papers" action={<Link href="/student/library?tab=saved" className="text-xs font-medium text-[#2f855a] hover:underline">View all</Link>}>
          {savedList.length === 0 ? <EmptyState icon={<BookMarked size={22} />} title="No saved papers" body="Use “Save paper” on any paper to keep it here." /> : (
            <ul className="divide-y divide-gray-100">
              {savedList.map((b) => <li key={b.paperKey} className="py-2.5 first:pt-0 last:pb-0"><PaperLink paperKey={b.paperKey} meta={`Saved ${fmtWhen(b.createdAt)}`} /></li>)}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Stat({ icon, label, value, hint, tone = "gray" }: { icon: React.ReactNode; label: string; value: number; hint?: string; tone?: "gray" | "emerald" | "amber" | "orange" }) {
  const tones = { gray: "bg-gray-100 text-gray-700", emerald: "bg-emerald-50 text-emerald-700", amber: "bg-amber-50 text-amber-700", orange: "bg-orange-50 text-orange-600" };
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}>{icon}</span>
      <div className="min-w-0">
        <p className="text-2xl font-black leading-none text-gray-900">{value.toLocaleString("en-US")}</p>
        <p className="mt-1 text-xs font-medium text-gray-700">{label}</p>
        {hint && <p className="truncate text-[11px] text-gray-400">{hint}</p>}
      </div>
    </div>
  );
}
