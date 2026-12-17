import { BookOpenCheck, Download } from "lucide-react";
import { getBoard } from "@/lib/papers/taxonomy";
import { sourceName, type Solved } from "@/lib/papers/model";

/** Solved past-paper compilations for one class/subject (or one paper). Server component. */
export default function SolvedList({ solved, heading = "Solved past papers", compact = false }: { solved: Solved[]; heading?: string; compact?: boolean }) {
  if (!solved.length) return null;
  return (
    <section className={`max-w-6xl mx-auto ${compact ? "mt-8" : "mt-14"}`}>
      <div className="mb-5 rounded-lg bg-gradient-to-r from-indigo-500 to-violet-600 py-3 px-5 flex items-center justify-between text-white">
        <span className="text-lg font-semibold flex items-center gap-2"><BookOpenCheck size={20} /> {heading}</span>
        <span className="text-xs font-medium bg-white/20 rounded-full px-3 py-1">{solved.length} file{solved.length === 1 ? "" : "s"}</span>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2">
        {solved.map((s) => (
          <li key={s.url} className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 flex items-start gap-3">
            <BookOpenCheck className="text-indigo-600 shrink-0 mt-0.5" size={22} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-gray-800">{s.title}</p>
              <p className="text-xs text-gray-500 mt-0.5">
                {s.board === "all" ? "All Punjab boards" : getBoard(s.board)?.name ?? s.board}
                {s.years ? ` · ${s.years[0] === s.years[1] ? s.years[0] : `${s.years[0]}–${s.years[1]}`}` : ""}
                {s.source ? ` · ${sourceName(s.source)}` : ""}
              </p>
            </div>
            <a
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md bg-indigo-600 text-white px-3 py-1.5 text-xs font-medium hover:bg-indigo-700 shrink-0"
            >
              <Download size={13} /> PDF
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[11px] text-gray-400">
        Solved papers are compilations published by third-party teachers. They are linked as published; PakTestPro has not checked every answer.
      </p>
    </section>
  );
}
