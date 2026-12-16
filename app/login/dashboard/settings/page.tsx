"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useStore, updateAccount, fmtDay, type Account } from "@/lib/store";

export default function SettingsPage() {
  const router = useRouter();
  const { ready, session, account } = useStore();

  useEffect(() => {
    if (ready && session && session.role !== "admin") router.replace("/login/dashboard");
  }, [ready, session, router]);

  if (!ready) return null;
  return <SettingsForm key={account.email} initial={account} />;
}

function SettingsForm({ initial }: { initial: Account }) {
  const [form, setForm] = useState({ institute: initial.institute, address: initial.address, phone: initial.phone, email: initial.email });
  const [saved, setSaved] = useState(false);
  const account = initial;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    updateAccount(form);
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold text-gray-800 mb-6">Account Settings</h1>
      <form onSubmit={submit} className="bg-white shadow rounded-lg p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium mb-1">Institute name</label>
            <input required value={form.institute} onChange={(e) => setForm({ ...form, institute: e.target.value })} className="w-full border rounded-lg px-4 py-2" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium mb-1">Address</label>
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full border rounded-lg px-4 py-2" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Principal contact</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full border rounded-lg px-4 py-2" placeholder="03xx-xxxxxxx" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Login email</label>
            <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full border rounded-lg px-4 py-2" />
          </div>
        </div>

        <div className="rounded-lg bg-[#E8F3EA] px-4 py-3 text-sm text-gray-700 flex items-center justify-between">
          <span>Subscription valid till <strong>{fmtDay(account.validTill)}</strong></span>
          <a href="https://wa.me/923064869689" target="_blank" rel="noopener noreferrer" className="text-[#2f855a] font-semibold hover:underline">Renew via WhatsApp</a>
        </div>

        <div className="flex justify-end gap-3 pt-2 items-center">
          {saved && <span className="text-sm text-emerald-700">Saved</span>}
          <button type="submit" className="px-5 py-2 rounded-lg bg-[#2f855a] text-white">Save changes</button>
        </div>
      </form>
    </div>
  );
}
