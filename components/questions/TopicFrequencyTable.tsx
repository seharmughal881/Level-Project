// Topic frequency for the current filter: how many appearance records each topic carries in the
// dataset. The heading changes with the evidence, so a topic is only ever called "important"
// when the records behind it were checked and span more than one year.
import { BarChart3 } from "lucide-react";
import { getBoard } from "@/lib/papers/taxonomy";
import { topicTier, type TopicFrequency } from "@/lib/questions/model";

export default function TopicFrequencyTable({ rows, limit = 12 }: { rows: TopicFrequency[]; limit?: number }) {
  if (rows.length === 0) return null;
  const shown = rows.slice(0, limit);
  const max = shown[0]?.appearances || 1;
  const anyVerified = rows.some((r) => topicTier(r) === "verified");

  return (
    <section className="mx-auto mb-10 max-w-5xl rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <header className="mb-1 flex items-center gap-2">
        <BarChart3 size={18} className="text-[#2f855a]" />
        <h2 className="text-base font-semibold text-gray-900">
          {anyVerified ? "Topics by recorded appearances" : "Topics by recorded appearances (unchecked)"}
        </h2>
      </header>
      <p className="mb-4 text-xs text-gray-500">
        Counted from the appearance records in this dataset only — not from the full archive, and not a
        forecast. A topic is described as important only once its records have been checked against the
        papers and span more than one year.
      </p>

      <ul className="divide-y divide-gray-100">
        {shown.map((r) => {
          const tier = topicTier(r);
          return (
            <li key={`${r.chapter}/${r.topic}`} className="py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-sm font-semibold text-gray-900">
                  {r.topicName}
                  {tier === "verified" && (
                    <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                      Important · verified
                    </span>
                  )}
                </p>
                <p className="text-xs text-gray-500">{r.chapterName}</p>
              </div>
              <div className="mt-1.5 flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                  <div
                    className={`h-full rounded-full ${tier === "verified" ? "bg-[#2f855a]" : "bg-amber-400"}`}
                    style={{ width: `${Math.round((r.appearances / max) * 100)}%` }}
                  />
                </div>
                <span className="w-28 shrink-0 text-right text-xs text-gray-600">
                  <strong className="text-gray-900">{r.appearances}</strong> record{r.appearances === 1 ? "" : "s"}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-gray-500">
                {r.questions} question{r.questions === 1 ? "" : "s"} ·{" "}
                {r.years.length ? `${r.years.length === 1 ? r.years[0] : `${r.years[r.years.length - 1]}–${r.years[0]}`}` : "no year"} ·{" "}
                {r.boards.length} board{r.boards.length === 1 ? "" : "s"} ({r.boards.map((b) => getBoard(b)?.short ?? b).join(", ")}) ·{" "}
                {r.verifiedAppearances} checked
              </p>
            </li>
          );
        })}
      </ul>

      {rows.length > shown.length && (
        <p className="mt-3 text-xs text-gray-500">Showing the {shown.length} most-recorded topics of {rows.length}.</p>
      )}
    </section>
  );
}
