"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, ExternalLink, Trash2, Pencil, Printer, X, FilePlus2 } from "lucide-react";
import { useStore, deleteSavedPaper, renameSavedPaper, fmtDate, type SavedPaper } from "@/lib/store";
import { getBoard, getClass, getSubject, type ClassId } from "@/lib/papers/taxonomy";

const EXAMS = ["Daily", "Weekly", "Monthly", "Half Book Test", "Full Book Test", "Send Up", "Past Paper", "Other"];

export default function SavedPapersPage() {
  const { savedPapers } = useStore();
  const [search, setSearch] = useState("");
  const [viewing, setViewing] = useState<SavedPaper | null>(null);
  const [editing, setEditing] = useState<SavedPaper | null>(null);

  const q = search.toLowerCase();
  const list = savedPapers.filter((p) =>
    [p.paperName, p.examName, getClass(p.classId as ClassId)?.label, getSubject(p.classId as ClassId, p.subject)?.name, p.createdBy]
      .join(" ").toLowerCase().includes(q),
  );

  const remove = (p: SavedPaper) => {
    if (confirm(`Delete "${p.paperName}"?`)) deleteSavedPaper(p.id);
  };

  return (
    <div className="min-h-full">
      <div className="flex justify-between items-center mb-4 flex-wrap gap-3">
        <h1 className="text-2xl font-semibold text-gray-800">Saved Papers</h1>
        <div className="flex gap-3">
          <input
            type="text"
            placeholder="Search…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-56 px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2f855a]"
          />
          <Link href="/login/dashboard/getsyllabus" className="inline-flex items-center gap-2 bg-[#2f855a] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#276749]">
            <FilePlus2 size={16} /> New paper
          </Link>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead className="bg-[#1f3d2b] text-white">
            <tr>
              <th className="p-3 text-left">#</th>
              <th className="p-3 text-left">Paper Name</th>
              <th className="p-3 text-left">Exam</th>
              <th className="p-3 text-left">Class</th>
              <th className="p-3 text-left">Subject</th>
              <th className="p-3 text-left">Files</th>
              <th className="p-3 text-left">Created</th>
              <th className="p-3 text-left">By</th>
              <th className="p-3 text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 ? (
              <tr>
                <td colSpan={9} className="text-center p-8 text-gray-500">
                  {savedPapers.length === 0 ? (
                    <>No saved papers yet. <Link href="/login/dashboard/getsyllabus" className="text-[#2f855a] font-semibold">Generate your first paper</Link>.</>
                  ) : "No records match your search."}
                </td>
              </tr>
            ) : (
              list.map((p, i) => (
                <tr key={p.id} className="border-b hover:bg-gray-50">
                  <td className="p-3">{i + 1}</td>
                  <td className="p-3 font-medium text-gray-800">{p.paperName}</td>
                  <td className="p-3">{p.examName}</td>
                  <td className="p-3">{getClass(p.classId as ClassId)?.label ?? p.classId}</td>
                  <td className="p-3">{getSubject(p.classId as ClassId, p.subject)?.name ?? p.subject}</td>
                  <td className="p-3">{p.items.length}</td>
                  <td className="p-3 whitespace-nowrap">{fmtDate(p.createdAt)}</td>
                  <td className="p-3">{p.createdBy}</td>
                  <td className="p-3 whitespace-nowrap">
                    <button onClick={() => setViewing(p)} className="text-[#2f855a] hover:underline mr-3">View</button>
                    <button onClick={() => setEditing(p)} className="text-blue-600 hover:underline mr-3"><Pencil size={14} className="inline" /> Edit</button>
                    <button onClick={() => remove(p)} className="text-red-600 hover:underline"><Trash2 size={14} className="inline" /> Delete</button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-gray-600">{list.length} record(s)</p>

      {viewing && <ViewModal paper={viewing} onClose={() => setViewing(null)} />}
      {editing && <EditModal paper={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ViewModal({ paper, onClose }: { paper: SavedPaper; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4" onClick={onClose}>
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 bg-[#2f855a] text-white">
          <div>
            <h2 className="font-semibold">{paper.paperName}</h2>
            <p className="text-xs opacity-80">{paper.examName} · {getClass(paper.classId as ClassId)?.label} · {getSubject(paper.classId as ClassId, paper.subject)?.name}</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => window.print()} title="Print list" className="hover:opacity-80"><Printer size={18} /></button>
            <button onClick={onClose} aria-label="Close" className="hover:opacity-80"><X size={20} /></button>
          </div>
        </div>
        <div className="p-6 max-h-[60vh] overflow-y-auto">
          {paper.items.length === 0 ? (
            <p className="text-sm text-gray-500">This paper has no files attached.</p>
          ) : (
            <ul className="divide-y">
              {paper.items.map((it) => (
                <li key={`${it.year}/${it.board}`} className="flex items-center justify-between py-3 text-sm">
                  <span className="text-gray-800">
                    {getBoard(it.board)?.name ?? it.board} <span className="text-gray-400">·</span> {it.year}
                  </span>
                  <span className="flex gap-2">
                    <a href={it.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md bg-emerald-50 text-emerald-700 px-2.5 py-1.5 text-xs hover:bg-emerald-100"><ExternalLink size={13} /> View</a>
                    <a href={it.url} download target={it.url.startsWith("/") ? undefined : "_blank"} className="inline-flex items-center gap-1 rounded-md bg-[#2f855a] text-white px-2.5 py-1.5 text-xs hover:bg-[#276749]"><Download size={13} /> Download</a>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function EditModal({ paper, onClose }: { paper: SavedPaper; onClose: () => void }) {
  const [name, setName] = useState(paper.paperName);
  const [exam, setExam] = useState(paper.examName);
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    renameSavedPaper(paper.id, name.trim() || paper.paperName, exam);
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4" onClick={onClose}>
      <form onSubmit={save} className="bg-white w-full max-w-md rounded-2xl shadow-xl p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold text-gray-800">Edit paper</h2>
        <div>
          <label className="block text-sm font-medium mb-1">Paper name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} required className="w-full border rounded-lg px-4 py-2" />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Exam</label>
          <select value={exam} onChange={(e) => setExam(e.target.value)} className="w-full border rounded-lg px-4 py-2">
            {EXAMS.map((x) => <option key={x}>{x}</option>)}
          </select>
        </div>
        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border">Cancel</button>
          <button type="submit" className="px-5 py-2 rounded-lg bg-[#2f855a] text-white">Save</button>
        </div>
      </form>
    </div>
  );
}
