"use client";

// Frame for every /student page: loads the profile, shows onboarding until one exists,
// then the sub-navigation and the page. Loading, error and empty states live here once.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Award, BarChart3, CalendarClock, CloudDownload, GraduationCap, LayoutDashboard, Library as LibraryIcon, Settings, Sparkles, TrendingUp } from "lucide-react";
import { useRepoQuery, type StudentProfile } from "@/lib/data";
import Dashboard from "./Dashboard";
import Downloads from "./Downloads";
import Planner from "@/components/planner/Planner";
import Library from "./Library";
import ProfileForm from "./ProfileForm";
import SettingsPanel from "./SettingsPanel";
import DailyChallenge from "./engagement/DailyChallenge";
import EngagementPanel from "./engagement/EngagementPanel";
import { ErrorState, Skeleton } from "./ui";

export type StudentPage = "dashboard" | "challenge" | "progress" | "achievements" | "stats" | "library" | "planner" | "settings" | "downloads";

const TABS = [
  { href: "/student", label: "Dashboard", icon: LayoutDashboard },
  { href: "/student/challenge", label: "Daily challenge", icon: Sparkles },
  { href: "/student/progress", label: "Progress", icon: TrendingUp },
  { href: "/student/achievements", label: "Achievements", icon: Award },
  { href: "/student/stats", label: "Statistics", icon: BarChart3 },
  { href: "/student/library", label: "My papers", icon: LibraryIcon },
  { href: "/student/planner", label: "Planner", icon: CalendarClock },
  { href: "/student/downloads", label: "Offline", icon: CloudDownload },
  { href: "/student/settings", label: "Settings", icon: Settings },
];

function Page({ page, profile }: { page: StudentPage; profile: StudentProfile }) {
  if (page === "downloads") return <Downloads />;
  if (page === "library") return <Suspense fallback={<Skeleton className="h-40" />}><Library profile={profile} /></Suspense>;
  if (page === "planner") return <Suspense fallback={<Skeleton className="h-40" />}><Planner profile={profile} /></Suspense>;
  if (page === "settings") return <SettingsPanel profile={profile} />;
  if (page === "challenge") return <DailyChallenge profile={profile} />;
  // The progress page reads its sub-tab from the query string, so it needs a Suspense boundary.
  if (page === "progress") return <Suspense fallback={<Skeleton className="h-64" />}><EngagementPanel profile={profile} view="progress" /></Suspense>;
  if (page === "achievements") return <EngagementPanel profile={profile} view="achievements" />;
  if (page === "stats") return <EngagementPanel profile={profile} view="stats" />;
  return <Dashboard profile={profile} />;
}

export default function StudentShell({ page }: { page: StudentPage }) {
  const pathname = usePathname();
  const { data: profile, loading, error, reload } = useRepoQuery((repo) => repo.profile.get());
  // Offline downloads belong to the device, not to a profile: show them before onboarding, and
  // even when this browser refuses the storage the rest of the student zone is built on.
  const standalone = page === "downloads";

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:py-10">
      {loading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading your dashboard">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-40 w-full" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        </div>
      ) : error && !standalone ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (!profile || !profile.classId) && !standalone ? (
        <Onboarding />
      ) : (
        <>
          <nav aria-label="Student" className="mb-6 flex gap-1 overflow-x-auto rounded-xl bg-[#E8F3EA] p-1">
            {TABS.map((t) => {
              const active = t.href === "/student" ? pathname === "/student" : pathname.startsWith(t.href);
              return (
                <Link key={t.href} href={t.href} className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${active ? "bg-white text-[#2f855a] shadow-sm" : "text-gray-700 hover:bg-white/60"}`} aria-current={active ? "page" : undefined}>
                  <t.icon size={16} /> {t.label}
                </Link>
              );
            })}
          </nav>
          {standalone && (!profile || !profile.classId) ? <Downloads /> : <Page page={page} profile={profile!} />}
        </>
      )}
    </main>
  );
}

function Onboarding() {
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-8 rounded-2xl bg-gradient-to-br from-[#2f855a] to-teal-600 p-6 text-white sm:p-8">
        <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide"><GraduationCap size={14} /> Student zone</span>
        <h1 className="mt-3 text-2xl font-bold sm:text-3xl">Set up your preparation</h1>
        <p className="mt-2 max-w-xl text-sm text-emerald-50">Tell us your class, board and subjects. Your dashboard will track every past paper you open or complete, show subject-wise progress and count down to your exam. Everything is saved on this device.</p>
      </div>
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
        <ProfileForm initial={null} submitLabel="Create my dashboard" />
      </div>
    </div>
  );
}
