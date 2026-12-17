"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import { getRepo, type ProfileInput, type StudentProfile } from "@/lib/data";
import { groupSubjects } from "@/lib/papers/model";
import { suggestedWeeklyTarget } from "@/lib/engagement/goals";
import { BOARDS, CLASSES, SUBJECTS, isClassId, type ClassId } from "@/lib/papers/taxonomy";

export default function ProfileForm({ initial, onSaved, submitLabel = "Save" }: { initial: StudentProfile | null; onSaved?: (p: StudentProfile) => void; submitLabel?: string }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [classId, setClassId] = useState<ClassId | undefined>(initial?.classId);
  const [board, setBoard] = useState(initial?.board ?? "");
  const [subjects, setSubjects] = useState<string[]>(initial?.subjects ?? []);
  const [examDate, setExamDate] = useState(initial?.examDate ?? "");
  const [dailyTarget, setDailyTarget] = useState(initial?.dailyTarget ?? 2);
  const [weeklyTarget, setWeeklyTarget] = useState(initial?.weeklyTarget ?? suggestedWeeklyTarget(initial?.dailyTarget ?? 2));
  const [revisionReminders, setRevisionReminders] = useState(initial?.revisionReminders !== false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const pickClass = (id: ClassId) => { setClassId(id); setSubjects((s) => s.filter((slug) => SUBJECTS[id].some((x) => x.slug === slug))); };
  const toggleSubject = (slug: string) => setSubjects((s) => (s.includes(slug) ? s.filter((x) => x !== slug) : [...s, slug]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setSaved(false);
    if (!name.trim()) return setError("Please enter your name.");
    if (!classId) return setError("Please choose your class.");
    if (subjects.length === 0) return setError("Pick at least one subject you are preparing.");
    const patch: ProfileInput = {
      name: name.trim(),
      classId,
      board: board || undefined,
      subjects,
      examDate: examDate || undefined,
      dailyTarget: Math.max(1, Math.min(20, Math.round(dailyTarget) || 1)),
      weeklyTarget: Math.max(1, Math.min(100, Math.round(weeklyTarget) || 1)),
      revisionReminders,
    };
    setSaving(true);
    try { const p = await getRepo().profile.save(patch); setSaved(true); onSaved?.(p); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not save your profile."); }
    finally { setSaving(false); }
  };

  const field = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2f855a] focus:ring-2 focus:ring-emerald-100";

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Your name</span>
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ayesha Khan" autoComplete="name" required />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Board</span>
          <select className={field} value={board} onChange={(e) => setBoard(e.target.value)}>
            <option value="">Any Punjab board</option>
            {BOARDS.map((b) => <option key={b.slug} value={b.slug}>{b.short}</option>)}
          </select>
        </label>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-gray-700">Class</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CLASSES.map((c) => (
            <button key={c.id} type="button" onClick={() => pickClass(c.id)} aria-pressed={classId === c.id}
              className={`rounded-xl border p-3 text-left transition ${classId === c.id ? "border-[#2f855a] bg-[#E8F3EA] ring-2 ring-emerald-100" : "border-gray-200 bg-white hover:border-emerald-300"}`}>
              <span className="block text-lg font-bold text-gray-900">{c.label}</span>
              <span className="block text-xs text-gray-500">{c.title}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {classId && isClassId(classId) && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-gray-700">Subjects you are preparing <span className="text-gray-400">({subjects.length} selected)</span></legend>
          <div className="space-y-3">
            {groupSubjects(SUBJECTS[classId]).map((g) => (
              <div key={g.group}>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-400">{g.group}</p>
                <div className="flex flex-wrap gap-2">
                  {g.subjects.map((s) => {
                    const on = subjects.includes(s.slug);
                    return (
                      <button key={s.slug} type="button" onClick={() => toggleSubject(s.slug)} aria-pressed={on}
                        className={`rounded-full border px-3 py-1.5 text-sm transition ${on ? "border-[#2f855a] bg-[#2f855a] text-white" : "border-gray-200 bg-white text-gray-700 hover:border-emerald-300"}`}>
                        {s.name}{s.urdu ? <span className={`ml-1 text-xs ${on ? "text-emerald-100" : "text-gray-400"}`}>{s.urdu}</span> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </fieldset>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Exam date <span className="text-gray-400">(optional)</span></span>
          <input type="date" className={field} value={examDate} onChange={(e) => setExamDate(e.target.value)} />
          <span className="mt-1 block text-xs text-gray-500">The first paper of your board exam. Powers the countdown.</span>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Daily target</span>
          <div className="flex items-center gap-3">
            <input type="range" min={1} max={10} value={dailyTarget} onChange={(e) => setDailyTarget(Number(e.target.value))} className="flex-1 accent-[#2f855a]" aria-label="Papers per day" />
            <span className="w-24 text-sm font-semibold text-gray-800">{dailyTarget} paper{dailyTarget === 1 ? "" : "s"}/day</span>
          </div>
          <span className="mt-1 block text-xs text-gray-500">Past papers to study each day.</span>
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Weekly goal</span>
          <div className="flex items-center gap-3">
            <input type="range" min={1} max={40} value={weeklyTarget} onChange={(e) => setWeeklyTarget(Number(e.target.value))} className="flex-1 accent-[#2f855a]" aria-label="Papers per week" />
            <span className="w-24 text-sm font-semibold text-gray-800">{weeklyTarget}/week</span>
          </div>
          <span className="mt-1 block text-xs text-gray-500">What a good week looks like for you. Suggested: {suggestedWeeklyTarget(dailyTarget)} for a {dailyTarget}-a-day target.</span>
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-200 bg-white p-3">
          <input type="checkbox" checked={revisionReminders} onChange={(e) => setRevisionReminders(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#2f855a]" />
          <span>
            <span className="block text-sm font-medium text-gray-700">Revision reminders</span>
            <span className="mt-0.5 block text-xs text-gray-500">Bring a completed paper back after 3, 10, 30 and 90 days. Any reminder can be snoozed.</span>
          </span>
        </label>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {saved && !error && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">Saved.</p>}

      <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-[#2f855a] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#276749] disabled:opacity-60">
        <Save size={16} /> {saving ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
