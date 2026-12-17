"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { BookMarked, CheckCircle2, Clock, HelpCircle, Trash2 } from "lucide-react";
import { getRepo, useRepoQuery, type StudentProfile } from "@/lib/data";
import { newestFirst, recent } from "@/lib/data/metrics";
import { CLASSES, getSubject, type ClassId } from "@/lib/papers/taxonomy";
import { Card, EmptyState, ErrorState, PaperLink, Skeleton, fmtWhen } from "./ui";

const TABS = [
  { id: "saved", label: "Saved", icon: BookMarked },
  { id: "recent", label: "Recently viewed", icon: Clock },
  { id: "completed", label: "Completed", icon: CheckCircle2 },
  { id: "questions", label: "Saved questions", icon: HelpCircle },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** Saved questions grouped by the class and subject they belong to, newest group first. */
function groupQuestions(rows: { questionId: string; classId: ClassId; subject: string; createdAt: string }[]) {
  const groups = new Map<string, { classId: ClassId; subject: string; count: number; newest: string }>();
  for (const r of rows) {
    const key = `${r.classId}/${r.subject}`;
    const g = groups.get(key);
    if (!g) groups.set(key, { classId: r.classId, subject: r.subject, count: 1, newest: r.createdAt });
    else { g.count++; if (r.createdAt > g.newest) g.newest = r.createdAt; }
  }
  return [...groups.values()].sort((a, b) => b.newest.localeCompare(a.newest));
}

export default function Library({ profile }: { profile: StudentProfile }) {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.some((t) => t.id === params.get("tab")) ? params.get("tab") : "saved") as Tab;
  const { data, loading, error, reload } = useRepoQuery(async (repo) => ({ bookmarks: await repo.bookmarks.list(), views: await repo.views.list(), completions: await repo.completions.list(), questions: await repo.questionBookmarks.list() }), [profile.id]);

  const remove = (fn: () => Promise<unknown>) => fn().catch(() => reload());
  const removeBtn = (onClick: () => void, label: string) => (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="shrink-0 rounded-md p-2 text-gray-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
  );

  return (
    <div className="space-y-5">
      <div className="flex gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-white p-1">
        {TABS.map((t) => {
          const n = !data ? null : t.id === "saved" ? data.bookmarks.length : t.id === "recent" ? data.views.length : t.id === "completed" ? data.completions.length : data.questions.length;
          return (
            <button key={t.id} type="button" onClick={() => router.replace(`/student/library?tab=${t.id}`, { scroll: false })} aria-pressed={tab === t.id}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${tab === t.id ? "bg-[#E8F3EA] text-[#2f855a]" : "text-gray-700 hover:bg-gray-50"}`}>
              <t.icon size={16} /> {t.label}{n !== null && <span className="rounded-full bg-white px-1.5 text-xs text-gray-500 ring-1 ring-gray-200">{n}</span>}
            </button>
          );
        })}
      </div>

      <Card>
        {error ? <ErrorState message={error} onRetry={reload} /> : loading || !data ? (
          <div className="space-y-3" aria-busy="true">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : tab === "saved" ? (
          data.bookmarks.length === 0 ? <EmptyState icon={<BookMarked size={22} />} title="No saved papers" body="Use “Save paper” on any paper to keep it here for quick access." cta={{ href: `/past-papers/${profile.classId}`, label: "Browse papers" }} /> : (
            <ul className="divide-y divide-gray-100">
              {newestFirst(data.bookmarks).map((b) => <li key={b.id} className="py-3 first:pt-0 last:pb-0"><PaperLink paperKey={b.paperKey} meta={`Saved ${fmtWhen(b.createdAt)}`} right={removeBtn(() => remove(() => getRepo().bookmarks.remove(b.paperKey)), "Remove from saved")} /></li>)}
            </ul>
          )
        ) : tab === "recent" ? (
          data.views.length === 0 ? <EmptyState icon={<Clock size={22} />} title="Nothing viewed yet" body="Every past paper you open is listed here." cta={{ href: `/past-papers/${profile.classId}`, label: "Browse papers" }} /> : (
            <ul className="divide-y divide-gray-100">
              {recent(data.views, 200).map((v) => <li key={v.id} className="py-3 first:pt-0 last:pb-0"><PaperLink paperKey={v.paperKey} meta={`${fmtWhen(v.lastViewedAt)} · opened ${v.count}×${data.completions.some((c) => c.paperKey === v.paperKey) ? " · completed" : ""}`} right={removeBtn(() => remove(() => getRepo().views.remove(v.paperKey)), "Remove from history")} /></li>)}
            </ul>
          )
        ) : tab === "completed" ? (
          data.completions.length === 0 ? <EmptyState icon={<CheckCircle2 size={22} />} title="No completed papers" body="Solve a paper, then press “Mark as completed” on its page." cta={{ href: `/past-papers/${profile.classId}`, label: "Browse papers" }} /> : (
            <ul className="divide-y divide-gray-100">
              {[...data.completions].sort((a, b) => b.completedAt.localeCompare(a.completedAt)).map((c) => <li key={c.id} className="py-3 first:pt-0 last:pb-0"><PaperLink paperKey={c.paperKey} meta={`Completed ${fmtWhen(c.completedAt)}${c.score !== undefined && c.maxScore ? ` · ${c.score}/${c.maxScore}` : ""}`} right={removeBtn(() => remove(() => getRepo().completions.remove(c.paperKey)), "Un-mark completed")} /></li>)}
            </ul>
          )
        ) : (
          data.questions.length === 0 ? <EmptyState icon={<HelpCircle size={22} />} title="No saved questions" body="Use “Save question” in Repeated Questions to keep one here." cta={{ href: "/repeated-questions", label: "Repeated questions" }} /> : (
            <ul className="divide-y divide-gray-100">
              {groupQuestions(data.questions).map((g) => (
                <li key={`${g.classId}/${g.subject}`} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E8F3EA] text-xs font-bold text-[#2f855a]">
                    {CLASSES.find((c) => c.id === g.classId)?.label ?? g.classId}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/repeated-questions?class=${g.classId}&subject=${g.subject}&saved=1`} className="block truncate text-sm font-semibold text-gray-900 hover:text-[#2f855a]">
                      {getSubject(g.classId, g.subject)?.name ?? g.subject}
                    </Link>
                    <p className="truncate text-xs text-gray-500">
                      {g.count} saved question{g.count === 1 ? "" : "s"} · newest {fmtWhen(g.newest)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )
        )}
      </Card>
    </div>
  );
}
