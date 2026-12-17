"use client";

// The download manager: what is saved on this device, how much room it takes, and how to get
// rid of it. Deleting is as prominent as the list itself — a student on a 16 GB phone needs
// that more than they need a tidier screen.
import { useState } from "react";
import Link from "next/link";
import { CloudOff, FileDown, HardDrive, Loader2, Trash2, X } from "lucide-react";
import { downloads, partsOf, type SavedPaper } from "@/lib/offline/downloads";
import { useDownloads, useOnline } from "@/lib/offline/hooks";
import { formatBytes, MAX_SAVED_PAPERS } from "@/lib/offline/constants";
import { Bar, Card, EmptyState, ErrorState, PaperLink, Skeleton, fmtWhen } from "./ui";

export default function Downloads() {
  const { saved, tasks, storage, loading, error, reload } = useDownloads();
  const { online } = useOnline();
  const [confirmAll, setConfirmAll] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const totalBytes = saved.reduce((n, p) => n + p.size, 0);
  const usedPercent = storage && !storage.unknown ? (storage.usage / storage.quota) * 100 : null;

  const run = async (id: string, fn: () => Promise<void>, done: string) => {
    setBusy(id);
    setNote(null);
    try {
      await fn();
      setNote(done);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "That did not work.");
    } finally {
      setBusy(null);
      setConfirmAll(false);
    }
  };

  return (
    <div className="space-y-5">
      {!online && (
        <p className="flex items-center gap-2 rounded-xl bg-gray-800 px-4 py-3 text-sm text-white">
          <CloudOff size={16} aria-hidden /> You are offline. The papers below open from this device.
        </p>
      )}

      {/* ---- storage ---- */}
      <Card title="Storage on this device">
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
          <span className="text-gray-900">
            <strong className="text-2xl font-bold">{saved.length}</strong> of {MAX_SAVED_PAPERS} papers saved
          </span>
          <span className="text-gray-600">{formatBytes(totalBytes)} of papers</span>
        </div>
        {usedPercent !== null && storage ? (
          <div className="mt-4 space-y-1.5">
            <Bar percent={usedPercent} tone={usedPercent > 80 ? "amber" : "emerald"} />
            <p className="text-xs text-gray-500">
              This site is using {formatBytes(storage.usage)} of the {formatBytes(storage.quota)} your browser allows it.
              {usedPercent > 80 && " Remove a few papers to make room."}
            </p>
          </div>
        ) : (
          <p className="mt-3 text-xs text-gray-500">Your browser does not report how much space is left.</p>
        )}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-gray-100 pt-4">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void run("cache", () => downloads().clearBrowsingCache(), "Cached pages cleared. Saved papers were kept.")}
            className="inline-flex items-center gap-1.5 rounded-md border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:border-gray-400 disabled:opacity-60"
          >
            <HardDrive size={14} aria-hidden /> Clear cached pages
          </button>
          {saved.length > 0 &&
            (confirmAll ? (
              <span className="inline-flex flex-wrap items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                Delete all {saved.length} saved papers?
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void run("all", () => downloads().removeAll(), "All downloads were deleted.")}
                  className="rounded bg-red-600 px-2 py-1 font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  Delete all
                </button>
                <button type="button" onClick={() => setConfirmAll(false)} aria-label="Keep them" className="text-red-700 hover:text-red-900">
                  <X size={14} />
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmAll(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                <Trash2 size={14} aria-hidden /> Remove all downloads
              </button>
            ))}
        </div>
        {note && <p className="mt-3 text-xs text-gray-600">{note}</p>}
      </Card>

      {/* ---- in progress ---- */}
      {tasks.length > 0 && (
        <Card title="Downloading">
          <ul className="space-y-3">
            {tasks.map((t) => {
              const pct = t.total ? Math.min(100, Math.round((t.received / t.total) * 100)) : null;
              return (
                <li key={t.id} className="space-y-1.5">
                  <div className="flex items-center gap-2 text-sm">
                    {t.status === "error" ? (
                      <span className="text-red-600">{t.error}</span>
                    ) : (
                      <>
                        <Loader2 size={14} className="shrink-0 animate-spin text-[#2f855a]" aria-hidden />
                        <span className="min-w-0 flex-1 truncate text-gray-800">{t.title}</span>
                        <span className="shrink-0 text-xs text-gray-500">
                          {t.status === "queued" ? "Waiting…" : pct !== null ? `${pct}%` : formatBytes(t.received)}
                        </span>
                      </>
                    )}
                    <button type="button" onClick={() => downloads().cancel(t.id)} aria-label="Cancel download" className="shrink-0 text-gray-400 hover:text-red-600">
                      <X size={15} />
                    </button>
                  </div>
                  {t.status === "downloading" && pct !== null && <Bar percent={pct} />}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* ---- saved papers ---- */}
      <Card title="Saved for offline">
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading ? (
          <div className="space-y-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : saved.length === 0 ? (
          <EmptyState
            icon={<FileDown size={22} />}
            title="No papers saved yet"
            body="Open any past paper and press “Save for offline”. It will then open without internet."
            cta={{ href: "/past-papers", label: "Browse papers" }}
          />
        ) : (
          <ul className="divide-y divide-gray-100">
            {saved.map((p) => (
              <li key={p.id} className="py-3 first:pt-0 last:pb-0">
                <PaperLink
                  paperKey={p.id}
                  meta={`${formatBytes(p.size)}${partsOf(p).length > 1 ? ` · ${partsOf(p).length} parts` : ""} · saved ${fmtWhen(p.savedAt)}`}
                  right={<RowActions paper={p} busy={busy === p.id} onRemove={() => void run(p.id, () => downloads().remove(p.id), `“${p.title}” was removed.`)} />}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="px-1 text-xs text-gray-500">
        Downloads are stored by your browser on this device only. Clearing the browser&apos;s site data, or an
        Android low-storage clean-up, removes them. Nothing here is uploaded.{" "}
        <Link href="/student/settings" className="underline hover:text-gray-700">
          Student data settings
        </Link>
      </p>
    </div>
  );
}

function RowActions({ paper, busy, onRemove }: { paper: SavedPaper; busy: boolean; onRemove: () => void }) {
  const parts = partsOf(paper);
  return (
    <span className="flex shrink-0 items-center gap-1">
      {/* One link per file: a paper the board split into groups opens group by group. */}
      {parts.map((part, i) => (
        <a
          key={part.url}
          href={part.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-md p-2 text-gray-400 hover:bg-[#E8F3EA] hover:text-[#2f855a]"
          aria-label={`Open ${paper.title}${part.label ? ` – ${part.label}` : ""} as PDF`}
          title={part.label ? `Open ${part.label}` : "Open PDF"}
        >
          <FileDown size={16} />
          {parts.length > 1 && <span className="text-[11px] font-semibold">{i + 1}</span>}
        </a>
      ))}
      <button
        type="button"
        onClick={onRemove}
        disabled={busy}
        aria-label={`Remove ${paper.title} from this device`}
        title="Remove download"
        className="rounded-md p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
      </button>
    </span>
  );
}
