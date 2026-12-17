"use client";

import { useState } from "react";
import type { PaperPage } from "@/lib/papers/model";

/** Shows the scanned pages of a paper, one group/part per tab, with a zoom toggle. */
export default function PaperScanViewer({ pages, title }: { pages: PaperPage[]; title: string }) {
  const [active, setActive] = useState(0);
  const [fit, setFit] = useState<"width" | "actual">("width");
  if (!pages.length) return <p className="text-gray-500">No pages found for this paper.</p>;
  const page = pages[Math.min(active, pages.length - 1)];

  return (
    <div className="rounded-2xl border border-gray-200 shadow-md bg-gray-50 overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 bg-white px-3 py-2">
        {pages.map((p, i) => (
          <button
            key={p.image}
            onClick={() => setActive(i)}
            className={`rounded-full px-3 py-1 text-xs font-semibold border transition ${i === active ? "bg-[#2f855a] text-white border-[#2f855a]" : "bg-white text-gray-700 border-gray-200 hover:border-[#2f855a]"}`}
          >
            {p.label || `Page ${i + 1}`}
          </button>
        ))}
        <button onClick={() => setFit(fit === "width" ? "actual" : "width")} className="ml-auto text-xs text-gray-600 underline">
          {fit === "width" ? "Actual size" : "Fit to width"}
        </button>
      </div>
      <div className="overflow-auto max-h-[85vh] p-3 flex justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={page.image}
          alt={`${title} – ${page.label}`}
          className={fit === "width" ? "w-full h-auto max-w-4xl shadow" : "max-w-none shadow"}
          loading="eager"
        />
      </div>
      {pages.length > 1 && (
        <div className="flex items-center justify-between border-t border-gray-200 bg-white px-3 py-2 text-xs text-gray-600">
          <button disabled={active === 0} onClick={() => setActive(active - 1)} className="disabled:opacity-30">← Previous</button>
          <span>{active + 1} / {pages.length}</span>
          <button disabled={active === pages.length - 1} onClick={() => setActive(active + 1)} className="disabled:opacity-30">Next →</button>
        </div>
      )}
    </div>
  );
}
