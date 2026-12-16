"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addSubUser } from "@/lib/store";

export default function AddSubUserPage() {
  const router = useRouter();
  const [form, setForm] = useState({ fullName: "", contact: "", email: "", password: "", status: "Active" as "Active" | "Inactive" });
  const [error, setError] = useState<string | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addSubUser(form);
    if (!res.ok) { setError(res.error ?? "Could not add user."); return; }
    router.push("/login/dashboard/SubUsers");
  };

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-semibold mb-6">Add New Sub User</h1>
      <form onSubmit={handleSubmit} className="bg-white shadow rounded-lg p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Full Name</label>
          <input type="text" name="fullName" required value={form.fullName} onChange={handleChange} className="w-full border rounded-lg px-4 py-2" placeholder="Enter full name" />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Contact Number</label>
          <input type="tel" name="contact" required value={form.contact} onChange={handleChange} className="w-full border rounded-lg px-4 py-2" placeholder="03xx-xxxxxxx" />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Email</label>
          <input type="email" name="email" required value={form.email} onChange={handleChange} className="w-full border rounded-lg px-4 py-2" placeholder="teacher@school.com" />
          <p className="text-xs text-gray-500 mt-1">The teacher logs in with this email and the password below.</p>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Password</label>
          <input type="text" name="password" required minLength={6} value={form.password} onChange={handleChange} className="w-full border rounded-lg px-4 py-2" placeholder="At least 6 characters" />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Status</label>
          <select name="status" value={form.status} onChange={handleChange} className="w-full border rounded-lg px-4 py-2">
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>

        {error && <p className="text-sm rounded-md bg-red-50 text-red-600 px-3 py-2">{error}</p>}

        <div className="flex justify-end gap-3 pt-4">
          <button type="button" onClick={() => router.back()} className="px-4 py-2 rounded-lg border">Cancel</button>
          <button type="submit" className="px-5 py-2 rounded-lg bg-[#2f855a] text-white">Save</button>
        </div>
      </form>
    </div>
  );
}
