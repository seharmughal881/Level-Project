"use client";

// Sits in the paper viewer: records the view, and lets the student bookmark or mark the
// paper as completed. Everything goes through the student repository.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, BookmarkCheck, CheckCircle2, Circle, LayoutDashboard } from "lucide-react";
import { getRepo, useRepoQuery } from "@/lib/data";

// A view counts once per paper per 5 seconds, so React's development double-mount and quick
// re-renders do not inflate the counter.
const lastRecorded = new Map<string, number>();

export default function PaperActions({ paperKey }: { paperKey: string }) {
  const { data, loading, error } = useRepoQuery(async (repo) => ({ bookmarked: await repo.bookmarks.has(paperKey), completed: await repo.completions.has(paperKey), hasProfile: !!(await repo.profile.get()) }), [paperKey]);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const t = Date.now();
    if ((lastRecorded.get(paperKey) ?? 0) > t - 5000) return;
    lastRecorded.set(paperKey, t);
    try { getRepo().views.record(paperKey).catch(() => { /* storage full or blocked: viewing still works */ }); } catch { /* storage unsupported */ }
  }, [paperKey]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true); setActionError(null);
    try { await fn(); } catch (e) { setActionError(e instanceof Error ? e.message : "Could not save."); } finally { setBusy(false); }
  };

  if (error) return null; // storage unavailable: keep the viewer clean
  const disabled = loading || busy;
  const btn = "inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium transition disabled:opacity-60";

  return (
    <div className="flex w-full flex-wrap items-center gap-2 border-t border-emerald-100 pt-3">
      <button type="button" disabled={disabled} onClick={() => act(() => getRepo().bookmarks.toggle(paperKey))} aria-pressed={!!data?.bookmarked}
        className={`${btn} ${data?.bookmarked ? "border-amber-300 bg-amber-50 text-amber-800" : "border-gray-200 bg-white text-gray-700 hover:border-amber-300"}`}>
        {data?.bookmarked ? <BookmarkCheck size={16} /> : <Bookmark size={16} />} {data?.bookmarked ? "Saved" : "Save paper"}
      </button>
      <button type="button" disabled={disabled} onClick={() => act(() => getRepo().completions.toggle(paperKey))} aria-pressed={!!data?.completed}
        className={`${btn} ${data?.completed ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-gray-200 bg-white text-gray-700 hover:border-emerald-300"}`}>
        {data?.completed ? <CheckCircle2 size={16} /> : <Circle size={16} />} {data?.completed ? "Completed" : "Mark as completed"}
      </button>
      <Link href="/student" className="ml-auto inline-flex items-center gap-1.5 text-sm font-medium text-[#2f855a] hover:underline">
        <LayoutDashboard size={16} /> {data?.hasProfile ? "My dashboard" : "Track my preparation"}
      </Link>
      {actionError && <p className="w-full text-xs text-red-600">{actionError}</p>}
    </div>
  );
}
