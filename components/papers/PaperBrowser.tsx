"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Download, Eye, FileText, BookmarkPlus, Check, Search, BookOpenCheck, Image as ImageIcon } from "lucide-react";
import { BOARDS, YEARS, getBoard, getClass, type ClassId } from "@/lib/papers/taxonomy";
import { downloadPath, paperKey, solvedForPaper, sourceName, viewerPath, type Paper, type Solved } from "@/lib/papers/model";
import { savePaper, useStore } from "@/lib/store";

type Props = {
  classId: ClassId;
  subject: string;
  subjectName: string;
  papers: Paper[];
  solved?: Solved[];
  /** "browse" = public page; "select" = paper builder with checkboxes */
  mode?: "browse" | "select";
  selected?: Set<string>;
  onToggle?: (p: Paper) => void;
};

export { paperKey };

export default function PaperBrowser({ classId, subjectName, papers, solved = [], mode = "browse", selected, onToggle }: Props) {
  const [year, setYear] = useState<number | "all">("all");
  const [board, setBoard] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [showEmpty, setShowEmpty] = useState(false);
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const { ready, session } = useStore();

  const byKey = useMemo(() => new Map(papers.map((p) => [`${p.year}/${p.board}`, p])), [papers]);
  const yearCounts = useMemo(() => {
    const m = new Map<number, number>();
    for (const p of papers) m.set(p.year, (m.get(p.year) ?? 0) + 1);
    return m;
  }, [papers]);
  const yearsWithPapers = YEARS.filter((y) => yearCounts.has(y));
  const emptyYears = YEARS.filter((y) => !yearCounts.has(y));

  const q = query.trim().toLowerCase();
  const rows = YEARS.filter((y) => year === "all" || y === year)
    .filter((y) => showEmpty || year !== "all" || yearCounts.has(y))
    .map((y) => {
      const cells = BOARDS.filter((b) => board === "all" || b.slug === board)
        .filter((b) => !q || b.name.toLowerCase().includes(q) || String(y).includes(q))
        .map((b) => ({ board: b, paper: byKey.get(`${y}/${b.slug}`) ?? null }));
      return { year: y, cells, available: cells.filter((c) => c.paper).length };
    })
    .filter((r) => r.cells.length > 0);

  const quickSave = (p: Paper) => {
    savePaper({
      paperName: `${subjectName} ${getBoard(p.board)?.name ?? p.board} ${p.year}`,
      examName: "Past Paper",
      classId: p.class,
      subject: p.subject,
      items: [{ class: p.class, subject: p.subject, year: p.year, board: p.board, url: p.url ?? viewerPath(p) }],
    });
    setSavedKey(paperKey(p));
    setTimeout(() => setSavedKey(null), 1800);
  };

  const total = papers.length;
  const pdfTotal = papers.filter((p) => p.url).length;

  return (
    <div className="max-w-6xl mx-auto">
      {/* Filters */}
      <div className="rounded-2xl bg-[#E8F3EA] p-4 mb-8 flex flex-col gap-4">
        <div className="flex flex-wrap gap-2 items-center">
          <button
            onClick={() => setYear("all")}
            className={`px-3 py-1.5 rounded-full text-sm font-semibold border transition ${year === "all" ? "bg-[#2f855a] text-white border-[#2f855a]" : "bg-white text-gray-700 border-gray-200 hover:border-[#2f855a]"}`}
          >
            All years
          </button>
          {yearsWithPapers.map((y) => {
            const n = yearCounts.get(y) ?? 0;
            return (
              <button
                key={y}
                onClick={() => setYear(y)}
                className={`px-3 py-1.5 rounded-full text-sm font-semibold border transition ${year === y ? "bg-[#2f855a] text-white border-[#2f855a]" : "bg-white text-gray-700 border-gray-200 hover:border-[#2f855a]"}`}
                title={`${n} paper${n === 1 ? "" : "s"}`}
              >
                {y}
                <span className="ml-1 text-[10px] opacity-70">({n})</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-3 items-center">
          <select
            value={board}
            onChange={(e) => setBoard(e.target.value)}
            className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
          >
            <option value="all">All boards</option>
            {BOARDS.map((b) => (
              <option key={b.slug} value={b.slug}>{b.name}</option>
            ))}
          </select>
          <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm flex-1 min-w-[200px]">
            <Search size={16} className="text-gray-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search board or year…" className="outline-none w-full" />
          </div>
          <span className="text-sm text-gray-600 ml-auto">
            <strong className="text-[#2f855a]">{total}</strong> paper{total === 1 ? "" : "s"} for {getClass(classId).label} {subjectName}
            {total > 0 && (
              <span className="text-gray-500"> · {pdfTotal} PDF{total - pdfTotal > 0 ? `, ${total - pdfTotal} scanned` : ""}</span>
            )}
          </span>
        </div>
        {emptyYears.length > 0 && year === "all" && (
          <p className="text-xs text-gray-500">
            No paper found yet for {emptyYears.length === 1 ? emptyYears[0] : `${emptyYears.length} years (${emptyYears.slice().sort().join(", ")})`}.{" "}
            <button onClick={() => setShowEmpty((v) => !v)} className="underline text-[#2f855a]">
              {showEmpty ? "Hide empty years" : "Show empty years"}
            </button>
          </p>
        )}
      </div>

      {total === 0 && (
        <div className="rounded-2xl border border-dashed border-gray-300 p-10 text-center text-gray-500 mb-10">
          <FileText className="mx-auto mb-3 text-gray-300" size={40} />
          <p className="font-semibold text-gray-700">No {subjectName} papers have been added for {getClass(classId).label} class yet.</p>
          <p className="text-sm mt-1">They are being uploaded. Check back soon or <Link href="/contact" className="text-[#2f855a] font-semibold">contact us</Link>.</p>
        </div>
      )}

      {/* Years */}
      <div className="space-y-12">
        {rows.map((row) => (
          <div key={row.year}>
            <div className="mb-6 rounded-lg bg-gradient-to-r from-green-400 to-blue-700 py-3 px-5 flex items-center justify-between text-white">
              <span className="text-xl font-semibold">{row.year}</span>
              <span className="text-xs font-medium bg-white/20 rounded-full px-3 py-1">
                {row.available} / {row.cells.length} boards
              </span>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {row.cells.map(({ board: b, paper }) => {
                const key = paper ? paperKey(paper) : `${row.year}/${b.slug}`;
                const isSelected = !!paper && !!selected?.has(key);
                const solvedHere = paper ? solvedForPaper(solved, paper) : [];
                const scanned = !!paper && !paper.url;
                return (
                  <div
                    key={b.slug}
                    onClick={mode === "select" && paper ? () => onToggle?.(paper) : undefined}
                    className={`relative rounded-xl p-5 text-center shadow-md transition border ${
                      paper
                        ? `bg-white hover:shadow-xl ${mode === "select" ? "cursor-pointer" : ""} ${isSelected ? "border-[#2f855a] ring-2 ring-[#2f855a]/30" : "border-transparent"}`
                        : "bg-gray-50 border-dashed border-gray-200 text-gray-400"
                    }`}
                  >
                    {mode === "select" && paper && (
                      <span className={`absolute top-3 left-3 w-5 h-5 rounded border flex items-center justify-center ${isSelected ? "bg-[#2f855a] border-[#2f855a] text-white" : "border-gray-300 bg-white"}`}>
                        {isSelected && <Check size={14} />}
                      </span>
                    )}
                    {paper && (
                      <span className={`absolute top-3 right-3 text-[10px] font-semibold rounded-full px-2 py-0.5 ${scanned ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-600"}`}>
                        {scanned ? `${paper.pages?.length ?? 0} scans` : paper.files && paper.files.length > 1 ? `${paper.files.length} PDFs` : "PDF"}
                      </span>
                    )}
                    {scanned ? (
                      <ImageIcon className="mx-auto mb-3 text-amber-500" size={36} />
                    ) : (
                      <FileText className={`mx-auto mb-3 ${paper ? "text-red-500" : "text-gray-300"}`} size={36} />
                    )}
                    <h3 className={`text-sm font-semibold ${paper ? "text-gray-800" : "text-gray-400"}`}>{b.name}</h3>
                    <p className="text-xs text-gray-500">{subjectName} · {row.year}</p>
                    {paper?.title && <p className="text-[11px] text-gray-400 mt-1">{paper.title}</p>}

                    {paper ? (
                      mode === "browse" && (
                        <>
                          <div className="mt-4 flex items-center justify-center gap-2 text-xs font-medium">
                            <Link
                              href={viewerPath(paper)}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-50 text-emerald-700 px-2.5 py-1.5 hover:bg-emerald-100"
                            >
                              <Eye size={13} /> View
                            </Link>
                            <a
                              href={downloadPath(paper)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md bg-[#2f855a] text-white px-2.5 py-1.5 hover:bg-[#276749]"
                            >
                              <Download size={13} /> {scanned ? "PDF" : "Download"}
                            </a>
                            {ready && session && (
                              <button
                                onClick={() => quickSave(paper)}
                                title="Save to my papers"
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-1.5 ${savedKey === key ? "bg-emerald-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
                              >
                                {savedKey === key ? <Check size={13} /> : <BookmarkPlus size={13} />}
                              </button>
                            )}
                          </div>
                          {solvedHere.length > 0 && (
                            <a
                              href={solvedHere[0].url}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={solvedHere[0].title}
                              className="mt-2 inline-flex items-center gap-1 rounded-md bg-indigo-50 text-indigo-700 px-2.5 py-1 text-[11px] font-semibold hover:bg-indigo-100"
                            >
                              <BookOpenCheck size={12} /> Solved {solvedHere.length > 1 ? `(${solvedHere.length})` : ""}
                            </a>
                          )}
                          {paper.source && (
                            <p className="mt-2 text-[10px] text-gray-400">source: {sourceName(paper.source)}</p>
                          )}
                        </>
                      )
                    ) : (
                      <p className="mt-4 text-[11px] uppercase tracking-wide">Not available yet</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
