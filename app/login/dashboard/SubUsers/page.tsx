"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2, Eye, EyeOff } from "lucide-react";
import { useStore, deleteSubUser, updateSubUser, fmtDay, type SubUser } from "@/lib/store";

export default function SubUsersPage() {
  const router = useRouter();
  const { ready, session, subUsers } = useStore();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<SubUser | null>(null);
  const [showPw, setShowPw] = useState(false);

  useEffect(() => {
    if (ready && session && session.role !== "admin") router.replace("/login/dashboard");
  }, [ready, session, router]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return subUsers.filter((u) => [u.fullName, u.contact, u.email, u.status].join(" ").toLowerCase().includes(q));
  }, [search, subUsers]);

  const handleDelete = (u: SubUser) => {
    if (confirm(`Delete sub user "${u.fullName}"?`)) deleteSubUser(u.id);
  };

  const toggleStatus = (u: SubUser) => updateSubUser(u.id, { status: u.status === "Active" ? "Inactive" : "Active" });

  return (
    <div>
      <div className="flex justify-between items-center mb-4 flex-wrap gap-3">
        <h1 className="text-2xl font-semibold text-gray-800">Sub Users</h1>
        <Link href="/login/dashboard/SubUsers/AddNew" className="bg-[#2f855a] hover:bg-[#276749] text-white px-4 py-2 rounded-lg text-sm font-semibold">
          + ADD NEW
        </Link>
      </div>

      <div className="flex justify-between items-center mb-3 gap-3 flex-wrap">
        <button onClick={() => setShowPw((v) => !v)} className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900">
          {showPw ? <EyeOff size={16} /> : <Eye size={16} />} {showPw ? "Hide" : "Show"} passwords
        </button>
        <input type="text" placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} className="border rounded-lg px-4 py-2 w-64 focus:outline-none focus:ring-2 focus:ring-[#2f855a]" />
      </div>

      <div className="overflow-x-auto bg-white rounded-lg shadow">
        <table className="w-full text-sm text-left">
          <thead className="bg-[#1f3d2b] text-white">
            <tr>
              <th className="px-4 py-3">Sr</th>
              <th className="px-4 py-3">Full Name</th>
              <th className="px-4 py-3">Contact Number</th>
              <th className="px-4 py-3">Email Address</th>
              <th className="px-4 py-3">Password</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="text-center py-8 text-gray-500">
                  {subUsers.length === 0 ? <>No sub users yet. <Link href="/login/dashboard/SubUsers/AddNew" className="text-[#2f855a] font-semibold">Add the first one</Link>.</> : "No records match your search."}
                </td>
              </tr>
            ) : (
              filtered.map((u, index) => (
                <tr key={u.id} className="border-b hover:bg-gray-50">
                  <td className="px-4 py-2">{index + 1}</td>
                  <td className="px-4 py-2 font-medium text-gray-800">{u.fullName}</td>
                  <td className="px-4 py-2">{u.contact}</td>
                  <td className="px-4 py-2">{u.email}</td>
                  <td className="px-4 py-2 font-mono">{showPw ? u.password : "••••••"}</td>
                  <td className="px-4 py-2 whitespace-nowrap">{fmtDay(u.createdDate)}</td>
                  <td className="px-4 py-2">
                    <button onClick={() => toggleStatus(u)} title="Click to toggle" className={`px-2 py-1 rounded text-white text-xs ${u.status === "Active" ? "bg-green-600" : "bg-red-600"}`}>
                      {u.status}
                    </button>
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    <button onClick={() => setEditing(u)} className="text-blue-600 hover:underline mr-3"><Pencil size={14} className="inline" /> Edit</button>
                    <button onClick={() => handleDelete(u)} className="text-red-600 hover:underline"><Trash2 size={14} className="inline" /> Delete</button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-gray-600">{filtered.length} Record(s) Found</p>

      {editing && <EditModal user={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function EditModal({ user, onClose }: { user: SubUser; onClose: () => void }) {
  const [form, setForm] = useState({ fullName: user.fullName, contact: user.contact, email: user.email, password: user.password, status: user.status });
  const change = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [e.target.name]: e.target.value });
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    updateSubUser(user.id, { ...form, status: form.status as SubUser["status"] });
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4" onClick={onClose}>
      <form onSubmit={save} className="bg-white w-full max-w-lg rounded-2xl shadow-xl p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold text-gray-800">Edit sub user</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Full Name" name="fullName" value={form.fullName} onChange={change} required />
          <Field label="Contact Number" name="contact" value={form.contact} onChange={change} required placeholder="03xx-xxxxxxx" />
          <Field label="Email" name="email" type="email" value={form.email} onChange={change} required />
          <Field label="Password" name="password" value={form.password} onChange={change} required minLength={6} />
          <div>
            <label className="block text-sm font-medium mb-1">Status</label>
            <select name="status" value={form.status} onChange={change} className="w-full border rounded-lg px-4 py-2">
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border">Cancel</button>
          <button type="submit" className="px-5 py-2 rounded-lg bg-[#2f855a] text-white">Save</button>
        </div>
      </form>
    </div>
  );
}

function Field(props: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const { label, ...rest } = props;
  return (
    <div>
      <label className="block text-sm font-medium mb-1">{label}</label>
      <input {...rest} className="w-full border rounded-lg px-4 py-2" />
    </div>
  );
}
