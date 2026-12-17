"use client";

import { useRef, useState } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import { getRepo, type StudentDataExport, type StudentProfile } from "@/lib/data";
import ProfileForm from "./ProfileForm";
import { Card } from "./ui";

export default function SettingsPanel({ profile }: { profile: StudentProfile }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const exportData = async () => {
    try {
      const dump = await getRepo().exportAll();
      const blob = new Blob([JSON.stringify(dump, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `paktestpro-student-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      setMsg({ kind: "ok", text: "Backup downloaded." });
    } catch (e) { setMsg({ kind: "err", text: e instanceof Error ? e.message : "Export failed." }); }
  };

  const importData = async (file: File, mode: "merge" | "replace") => {
    try {
      const data = JSON.parse(await file.text()) as StudentDataExport;
      await getRepo().importAll(data, mode);
      setMsg({ kind: "ok", text: mode === "merge" ? "Backup merged into this device." : "Backup restored." });
    } catch (e) { setMsg({ kind: "err", text: e instanceof Error ? e.message : "Import failed." }); }
    finally { if (fileRef.current) fileRef.current.value = ""; }
  };

  const clear = async () => {
    try { await getRepo().clearAll(); setMsg({ kind: "ok", text: "All student data on this device was deleted." }); }
    catch (e) { setMsg({ kind: "err", text: e instanceof Error ? e.message : "Could not clear data." }); }
    finally { setConfirmClear(false); }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <Card title="Your profile">
          <ProfileForm initial={profile} submitLabel="Save changes" />
        </Card>
      </div>
      <div className="space-y-6">
        <Card title="Your data">
          <p className="text-sm text-gray-600">Everything is stored in this browser only. Download a backup to move it to another device, or to keep it when accounts arrive.</p>
          <div className="mt-4 flex flex-col gap-2">
            <button type="button" onClick={exportData} className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50"><Download size={16} /> Download backup</button>
            <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50">
              <Upload size={16} /> Restore from backup
              <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) importData(f, "merge"); }} />
            </label>
          </div>
          {msg && <p role={msg.kind === "err" ? "alert" : "status"} className={`mt-3 rounded-lg px-3 py-2 text-xs ${msg.kind === "err" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>{msg.text}</p>}
        </Card>
        <Card title="Danger zone">
          {confirmClear ? (
            <div className="space-y-3">
              <p className="text-sm text-red-700">This deletes your profile, history, saved and completed papers from this device. It cannot be undone.</p>
              <div className="flex gap-2">
                <button type="button" onClick={clear} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">Yes, delete everything</button>
                <button type="button" onClick={() => setConfirmClear(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmClear(true)} className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100"><Trash2 size={16} /> Delete all my data</button>
          )}
        </Card>
      </div>
    </div>
  );
}
