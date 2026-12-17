"use client";

// "Save for offline" on a paper page. One paper, one tap, with the progress and the size shown
// because the student is paying for the data.
//
// Nothing is downloaded without this button being pressed: the service worker never stores a
// PDF on its own.
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Download, Loader2, Trash2, X } from "lucide-react";
import { downloads, partsOf, supportsOffline, type PaperRef } from "@/lib/offline/downloads";
import { offlineParts } from "@/lib/offline/parts";
import { useSavedPaper } from "@/lib/offline/hooks";
import { formatBytes } from "@/lib/offline/constants";

export interface SavePaperProps {
  paperKey: string;
  /** Enough of the paper to work out which files it is made of, and to label them. */
  paper: { class: number; subject: string; year: number; board: string; url?: string; files?: { url: string; label?: string }[] };
  title: string;
  fileName: string;
}

/** True when the connection is slow or the student asked the browser to save data. */
function onACarefulConnection(): boolean {
  const c = (navigator as Navigator & { connection?: { effectiveType?: string; saveData?: boolean } }).connection;
  if (!c) return false;
  return c.saveData === true || c.effectiveType === "2g" || c.effectiveType === "slow-2g";
}

export default function SavePaperButton({ paperKey, paper, title, fileName }: SavePaperProps) {
  const { saved, task, loading } = useSavedPaper(paperKey);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  // Whether this browser can save anything is only knowable on the client, so the first render
  // has to match the server's (nothing) and the button appears a tick later.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const start = useCallback(async () => {
    setError(null);
    setConfirming(false);
    setBusy(true);
    const ref: PaperRef = {
      id: paperKey,
      parts: offlineParts(paper),
      title,
      fileName,
      classId: paper.class,
      subject: paper.subject,
      year: paper.year,
      board: paper.board,
    };
    try {
      await downloads().save(ref);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save this paper.");
    } finally {
      setBusy(false);
    }
  }, [paper, paperKey, title, fileName]);

  const remove = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      await downloads().remove(paperKey);
    } catch {
      setError("Could not remove this paper.");
    } finally {
      setBusy(false);
    }
  }, [paperKey]);

  if (!mounted || !supportsOffline()) return null;

  const btn = "inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium transition disabled:opacity-60";

  if (task && task.status === "downloading") {
    const pct = task.total ? Math.min(100, Math.round((task.received / task.total) * 100)) : null;
    const of = task.partCount > 1 ? ` (part ${task.part} of ${task.partCount})` : "";
    return (
      <span className="inline-flex items-center gap-2">
        <span className={`${btn} border-emerald-200 bg-emerald-50 text-emerald-800`}>
          <Loader2 size={16} className="animate-spin" aria-hidden />
          {pct === null ? `Saving… ${formatBytes(task.received)}${of}` : `Saving… ${pct}%${of}`}
        </span>
        <button
          type="button"
          onClick={() => downloads().cancel(paperKey)}
          className="text-xs text-gray-500 underline hover:text-gray-700"
        >
          Cancel
        </button>
      </span>
    );
  }

  if (saved) {
    const parts = partsOf(saved);
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        {/* The copies on this device. The page's own "Download PDF" may point at the source
            site, which is unreachable offline; these links always work. A paper the board
            published as separate groups gets one link per group, each named as the board named it. */}
        {parts.length > 1 ? (
          <span className={`${btn} flex-wrap border-emerald-300 bg-emerald-50 text-emerald-800`}>
            <CheckCircle2 size={16} aria-hidden /> Saved · {formatBytes(saved.size)} ·
            {parts.map((part, i) => (
              <a key={part.url} href={part.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-emerald-950">
                {part.label || `File ${i + 1}`}
              </a>
            ))}
          </span>
        ) : (
          <a href={parts[0].url} target="_blank" rel="noopener noreferrer" className={`${btn} border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100`}>
            <CheckCircle2 size={16} aria-hidden /> Open saved copy · {formatBytes(saved.size)}
          </a>
        )}
        <button type="button" onClick={() => void remove()} disabled={busy} className="inline-flex items-center gap-1 text-xs text-gray-500 underline hover:text-red-600">
          <Trash2 size={13} aria-hidden /> Remove
        </button>
      </span>
    );
  }

  if (confirming) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        <span>A paper is usually 2–5 MB. Download it now?</span>
        <button type="button" onClick={() => void start()} className="rounded bg-[#2f855a] px-2 py-1 font-semibold text-white">
          Download
        </button>
        <button type="button" onClick={() => setConfirming(false)} aria-label="Cancel" className="text-amber-700 hover:text-amber-900">
          <X size={14} />
        </button>
      </span>
    );
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={loading || busy}
        onClick={() => (onACarefulConnection() ? setConfirming(true) : void start())}
        className={`${btn} border-gray-200 bg-white text-gray-700 hover:border-[#2f855a] hover:text-[#2f855a]`}
      >
        <Download size={16} aria-hidden /> Save for offline
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
