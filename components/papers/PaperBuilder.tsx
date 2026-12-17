"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Save, ArrowLeft } from "lucide-react";
import PaperBrowser, { paperKey } from "@/components/papers/PaperBrowser";
import { savePaper } from "@/lib/store";
import type { ClassId } from "@/lib/papers/taxonomy";
import { viewerPath, type Paper } from "@/lib/papers/model";

const EXAMS = ["Daily", "Weekly", "Monthly", "Half Book Test", "Full Book Test", "Send Up", "Other"];

type Props = { classId: ClassId; classLabel: string; subject: string; subjectName: string; papers: Paper[] };

export default function PaperBuilder({ classId, classLabel, subject, subjectName, papers }: Props) {
  const router = useRouter();
  const [paperName, setPaperName] = useState(`${classLabel} ${subjectName}`);
  const [examName, setExamName] = useState("Monthly");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const toggle = (p: Paper) => {
    const k = paperKey(p);
    setSelected((prev) => { const n = new Set(prev); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  };
  const selectAll = () => setSelected(new Set(papers.map(paperKey)));
  const clear = () => setSelected(new Set());

  const save = () => {
    if (!paperName.trim()) { setError("Give the paper a name."); return; }
    const items = papers.filter((p) => selected.has(paperKey(p))).map((p) => ({ class: p.class, subject: p.subject, year: p.year, board: p.board, url: p.url ?? viewerPath(p) }));
    if (items.length === 0) { setError("Select at least one past paper to include."); return; }
    savePaper({ paperName: paperName.trim(), examName, classId, subject, items });
    router.push("/login/dashboard/savedpapers");
  };

  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <Link href="/login/dashboard/getsyllabus" aria-label="Back" className="text-gray-600 hover:text-gray-900"><ArrowLeft /></Link>
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Build Paper – {classLabel} {subjectName}</h1>
          <p className="text-xs text-gray-500 mt-0.5">Step 4 of 4 · pick the board papers to base this test on, then save</p>
        </div>
      </div>

      <div className="sticky top-0 z-30 bg-white/95 backdrop-blur rounded-2xl shadow border p-4 mb-8 grid gap-3 md:grid-cols-[1fr_200px_auto] items-end">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Paper name</label>
          <input value={paperName} onChange={(e) => setPaperName(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Exam</label>
          <select value={examName} onChange={(e) => setExamName(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm">
            {EXAMS.map((x) => <option key={x}>{x}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm text-gray-600 mr-1"><strong className="text-[#2f855a]">{selected.size}</strong> selected</span>
          <button onClick={selectAll} disabled={papers.length === 0} className="text-xs border rounded-lg px-3 py-2 hover:bg-gray-50 disabled:opacity-40">Select all</button>
          <button onClick={clear} disabled={selected.size === 0} className="text-xs border rounded-lg px-3 py-2 hover:bg-gray-50 disabled:opacity-40">Clear</button>
          <button onClick={save} className="inline-flex items-center gap-2 bg-[#2f855a] hover:bg-[#276749] text-white text-sm font-semibold rounded-lg px-4 py-2">
            <Save size={16} /> Save paper
          </button>
        </div>
        {error && <p className="md:col-span-3 text-xs text-red-600">{error}</p>}
      </div>

      <PaperBrowser classId={classId} subject={subject} subjectName={subjectName} papers={papers} mode="select" selected={selected} onToggle={toggle} />
    </div>
  );
}
