"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useStore, clearActivities, fmtDate } from "@/lib/store";

export default function ActivitiesPage() {
  const { activities, session } = useStore();
  const [search, setSearch] = useState("");
  const q = search.toLowerCase();
  const list = activities.filter((a) => [a.user, a.action, a.detail ?? ""].join(" ").toLowerCase().includes(q));

  return (
    <div>
      <div className="flex justify-between items-center mb-4 flex-wrap gap-3">
        <h1 className="text-2xl font-semibold text-gray-800">Account Activities</h1>
        <div className="flex gap-3">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" className="w-56 px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2f855a]" />
          {session?.role === "admin" && activities.length > 0 && (
            <button onClick={() => confirm("Clear the whole activity log?") && clearActivities()} className="inline-flex items-center gap-2 border border-red-200 text-red-600 px-4 py-2 rounded-lg text-sm hover:bg-red-50">
              <Trash2 size={16} /> Clear
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-[#1f3d2b] text-white">
            <tr>
              <th className="p-3 text-left">#</th>
              <th className="p-3 text-left">Date & time</th>
              <th className="p-3 text-left">User</th>
              <th className="p-3 text-left">Action</th>
              <th className="p-3 text-left">Detail</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 ? (
              <tr><td colSpan={5} className="text-center p-8 text-gray-500">No activity recorded.</td></tr>
            ) : (
              list.map((a, i) => (
                <tr key={a.id} className="border-b hover:bg-gray-50">
                  <td className="p-3">{i + 1}</td>
                  <td className="p-3 whitespace-nowrap">{fmtDate(a.at)}</td>
                  <td className="p-3">{a.user}</td>
                  <td className="p-3 font-medium text-gray-800">{a.action}</td>
                  <td className="p-3 text-gray-600">{a.detail ?? "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-gray-600">{list.length} record(s)</p>
    </div>
  );
}
