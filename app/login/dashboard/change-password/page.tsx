"use client";

import { useState } from "react";
import { changePassword } from "@/lib/store";

export default function ChangePasswordPage() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (next !== confirmPw) { setMsg({ ok: false, text: "New passwords do not match." }); return; }
    const res = changePassword(current, next);
    if (res.ok) { setMsg({ ok: true, text: "Password updated." }); setCurrent(""); setNext(""); setConfirmPw(""); }
    else setMsg({ ok: false, text: res.error ?? "Could not change password." });
  };

  return (
    <div className="max-w-lg">
      <h1 className="text-2xl font-semibold text-gray-800 mb-6">Change Password</h1>
      <form onSubmit={submit} className="bg-white shadow rounded-lg p-6 space-y-4">
        {[
          { label: "Current password", v: current, set: setCurrent, ac: "current-password" },
          { label: "New password", v: next, set: setNext, ac: "new-password" },
          { label: "Confirm new password", v: confirmPw, set: setConfirmPw, ac: "new-password" },
        ].map((f) => (
          <div key={f.label}>
            <label className="block text-sm font-medium mb-1">{f.label}</label>
            <input type="password" required minLength={f.ac === "new-password" ? 6 : undefined} autoComplete={f.ac} value={f.v} onChange={(e) => f.set(e.target.value)} className="w-full border rounded-lg px-4 py-2" />
          </div>
        ))}
        {msg && <p className={`text-sm rounded-md px-3 py-2 ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"}`}>{msg.text}</p>}
        <div className="flex justify-end pt-2">
          <button type="submit" className="px-5 py-2 rounded-lg bg-[#2f855a] text-white">Update password</button>
        </div>
      </form>
    </div>
  );
}
