"use client";

// The saved papers, listed on the offline fallback page. Rendered only once it has read the
// device, so the page's static half never depends on this JavaScript arriving: the offline
// page is precached, but the chunk for this component may not be.
import Link from "next/link";
import { FileDown } from "lucide-react";
import { useDownloads } from "@/lib/offline/hooks";
import { formatBytes } from "@/lib/offline/constants";
import { viewerPath } from "@/lib/papers/model";
import { parseKey } from "@/lib/data/metrics";

export default function OfflineLibrary() {
  const { saved, loading } = useDownloads();

  if (loading || saved.length === 0) return null;

  return (
    <section className="mt-10">
      <h2 className="mb-3 text-sm font-semibold text-gray-900">
        On this device · {saved.length} {saved.length === 1 ? "paper" : "papers"}
      </h2>
      <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {saved.slice(0, 12).map((p) => {
          const ref = parseKey(p.id);
          return (
            <li key={p.id} className="flex items-center gap-3 px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E8F3EA] text-[#2f855a]">
                <FileDown size={16} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                {ref ? (
                  <Link href={viewerPath(ref)} className="block truncate text-sm font-semibold text-gray-900 hover:text-[#2f855a]">
                    {p.title}
                  </Link>
                ) : (
                  <span className="block truncate text-sm font-semibold text-gray-900">{p.title}</span>
                )}
                <span className="text-xs text-gray-500">{formatBytes(p.size)}</span>
              </div>
              <a href={p.url} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs font-semibold text-[#2f855a] hover:underline">
                Open PDF
              </a>
            </li>
          );
        })}
      </ul>
      {saved.length > 12 && (
        <Link href="/student/downloads" className="mt-3 inline-block text-xs font-semibold text-[#2f855a] hover:underline">
          See all {saved.length} saved papers
        </Link>
      )}
    </section>
  );
}
