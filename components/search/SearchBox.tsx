"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Download, Eye, FileText, Image as ImageIcon, Search, X } from "lucide-react";
import { describeQuery, searchPapers, type SearchResult } from "@/lib/papers/search";
import { getBoard, getSubject, CLASSES } from "@/lib/papers/taxonomy";
import { viewerPath } from "@/lib/papers/model";

const EXAMPLES = ["9th physics lahore 2023", "10th english 2022", "fsc part 1 chemistry gujranwala", "12th mathematics pdf", "urdu 2019 multan"];

export default function SearchBox() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Debounced search + URL sync so results are shareable and survive refresh.
  useEffect(() => {
    const trimmed = q.trim();
    const t = setTimeout(() => {
      const url = trimmed ? `${pathname}?q=${encodeURIComponent(trimmed)}` : pathname;
      if ((params.get("q") ?? "") !== trimmed) router.replace(url, { scroll: false });
      if (!trimmed) { setResult(null); return; }
      setBusy(true);
      searchPapers(trimmed).then((r) => { setResult(r); setBusy(false); });
    }, 180);
    return () => clearTimeout(t);
  }, [q, pathname, params, router]);

  const subjectLinks = result && result.query.subjects.length && !result.query.years.length
    ? result.query.subjects.flatMap((s) => (result.query.classes.length ? result.query.classes : CLASSES.map((c) => c.id)).filter((c) => getSubject(c, s)).map((c) => ({ c, s })))
    : [];

  return (
    <div>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
        <input
          ref={inputRef}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Class, subject, board, year…"
          autoFocus
          enterKeyHint="search"
          className="w-full rounded-xl border border-gray-300 bg-white py-3.5 pl-12 pr-12 text-base shadow-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
        />
        {q && (
          <button type="button" aria-label="Clear" onClick={() => { setQ(""); inputRef.current?.focus(); }} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
            <X size={18} />
          </button>
        )}
      </label>

      {!q.trim() && (
        <div className="mt-4 flex flex-wrap gap-2">
          {EXAMPLES.map((e) => (
            <button key={e} type="button" onClick={() => setQ(e)} className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-700 hover:border-emerald-300 hover:bg-emerald-50">
              {e}
            </button>
          ))}
        </div>
      )}

      {result && (
        <div className="mt-6">
          <p className="text-sm text-gray-600">
            {busy ? "Searching…" : result.total === 0 ? "No papers match." : `${result.total.toLocaleString("en-US")} paper${result.total === 1 ? "" : "s"}${result.total > result.hits.length ? `, showing ${result.hits.length}` : ""}`}
            {describeQuery(result.query) && <span className="ml-2 text-gray-400">· {describeQuery(result.query)}</span>}
          </p>

          {subjectLinks.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {subjectLinks.map(({ c, s }) => (
                <Link key={`${c}/${s}`} href={`/past-papers/${c}/${s}`} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700">
                  All {CLASSES.find((x) => x.id === c)?.label} {getSubject(c, s)?.name} papers →
                </Link>
              ))}
            </div>
          )}

          <ul className="mt-4 divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
            {result.hits.map((h) => {
              const subj = getSubject(h.class, h.subject)?.name ?? h.subject;
              const board = getBoard(h.board)?.name ?? h.board;
              const cls = CLASSES.find((c) => c.id === h.class)?.label ?? h.class;
              const path = viewerPath(h);
              return (
                <li key={path} className="flex items-center gap-3 px-4 py-3">
                  <span className={`shrink-0 rounded-md p-2 ${h.kind === "pdf" ? "bg-red-50 text-red-600" : "bg-sky-50 text-sky-600"}`} title={h.kind === "pdf" ? "PDF" : "Scanned pages"}>
                    {h.kind === "pdf" ? <FileText size={18} /> : <ImageIcon size={18} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href={path} className="block truncate font-semibold text-gray-900 hover:text-emerald-700">
                      {cls} {subj} – {board} {h.year}
                    </Link>
                    <span className="text-xs text-gray-500">{h.kind === "pdf" ? "PDF" : "Scanned pages"}</span>
                  </div>
                  <Link href={path} className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50">
                    <Eye size={15} /> View
                  </Link>
                  <a href={`/api/paper-pdf/${h.class}/${h.subject}/${h.year}/${h.board}`} className="inline-flex items-center gap-1 rounded-lg bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700">
                    <Download size={15} /> <span className="hidden sm:inline">PDF</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
