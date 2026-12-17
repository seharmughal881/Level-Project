// States plainly where the numbers on this page come from, and what they are not. Rendered on
// every question-bank page: the counts are only meaningful next to this.
import { AlertTriangle, Info } from "lucide-react";
import type { BankStatus } from "@/lib/questions/model";

export default function EvidenceNotice({
  statuses,
  verifiedAppearances,
  appearances,
}: {
  /** Status of every bank whose questions are on the page. */
  statuses: BankStatus[];
  verifiedAppearances: number;
  appearances: number;
}) {
  const anySample = statuses.includes("sample");
  const noneVerified = appearances > 0 && verifiedAppearances === 0;

  return (
    <div className="mx-auto mb-8 max-w-5xl space-y-3">
      <div className="flex gap-3 rounded-xl border border-emerald-200 bg-[#E8F3EA] p-4 text-sm text-emerald-900">
        <Info size={18} className="mt-0.5 shrink-0" />
        <div className="space-y-1">
          <p className="font-semibold">How these counts are produced</p>
          <p>
            Every number here is a count of <strong>recorded appearances</strong> — one record per paper in
            this archive in which the question was read. Each record names its board, year and printed
            question number, and links to that paper so you can check it yourself. Nothing is estimated,
            weighted or scored.
          </p>
          <p>
            This is an analysis of papers that have already been taken. It is <strong>not</strong> a prediction
            of what will come in your exam, and a question appearing often in the past is no guarantee it will
            appear again.
          </p>
        </div>
      </div>

      {(anySample || noneVerified) && (
        <div role="note" className="flex gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div className="space-y-1">
            <p className="font-semibold">
              {noneVerified ? "None of these records has been checked against the original papers yet" : "Some of these records have not been checked yet"}
            </p>
            <p>
              A record counts as checked only once a person has opened the paper it cites and confirmed the
              wording and question number. Until then the counts below describe{" "}
              <strong>this dataset</strong> and not the boards&rsquo; papers, so no question or topic on this
              page is being called repeated or important. Open the linked paper under any question to check a
              record for yourself.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
