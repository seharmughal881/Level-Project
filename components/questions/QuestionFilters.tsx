"use client";

// Filter bar for the question bank. State lives in the URL so a filtered view can be shared,
// bookmarked and rendered on the server; this component only rewrites the query string.
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { Filter, RotateCcw, Search } from "lucide-react";
import { CLASSES, getBoard, type ClassId } from "@/lib/papers/taxonomy";
import { TYPE_LABELS, type Chapter, type QuestionType } from "@/lib/questions/model";

export interface FilterOptions {
  /** Class + subject pairs that actually have a question bank. */
  coverage: { class: ClassId; subject: string; subjectName: string; questions: number }[];
  /** Boards with at least one appearance record inside the current class/subject scope. */
  boards: string[];
  chapters: Chapter[];
}

export interface FilterValues {
  classId?: ClassId;
  subject?: string;
  board?: string;
  chapter?: string;
  type?: QuestionType;
  repeatedOnly: boolean;
  q?: string;
}

const select = "rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 disabled:bg-gray-50 disabled:text-gray-400";

export default function QuestionFilters({ options, values }: { options: FilterOptions; values: FilterValues }) {
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (searchTimer.current) clearTimeout(searchTimer.current); }, []);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  /** Rewrite the query string. Clearing a filter removes its key rather than leaving it empty. */
  const set = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === "") next.delete(k);
      else next.set(k, v);
    }
    // Subject, chapter and board only mean something inside the class they were chosen in.
    if ("class" in patch) { next.delete("subject"); next.delete("chapter"); next.delete("board"); }
    if ("subject" in patch) next.delete("chapter");
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  const classesWithBank = [...new Set(options.coverage.map((c) => c.class))];
  const subjects = options.coverage.filter((c) => !values.classId || c.class === values.classId);

  const active = !!(values.classId || values.subject || values.board || values.chapter || values.type || values.repeatedOnly || values.q);

  return (
    <div className="mx-auto mb-8 max-w-5xl rounded-2xl bg-[#E8F3EA] p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-emerald-900">
        <Filter size={16} /> Filter
        {pending && <span className="text-xs font-normal text-emerald-700">updating…</span>}
        {active && (
          <button
            type="button"
            onClick={() => startTransition(() => router.replace(pathname, { scroll: false }))}
            className="ml-auto inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 shadow-sm hover:bg-emerald-50"
          >
            <RotateCcw size={13} /> Clear all
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <label className="sr-only" htmlFor="qb-class">Class</label>
        <select id="qb-class" className={select} value={values.classId ?? ""} onChange={(e) => set({ class: e.target.value })}>
          <option value="">All classes</option>
          {CLASSES.filter((c) => classesWithBank.includes(c.id)).map((c) => (
            <option key={c.id} value={c.id}>{c.label} — {c.title}</option>
          ))}
        </select>

        <label className="sr-only" htmlFor="qb-subject">Subject</label>
        <select id="qb-subject" className={select} value={values.subject ?? ""} onChange={(e) => set({ subject: e.target.value })}>
          <option value="">All subjects</option>
          {/* A subject asked for in the URL that has no bank: kept visible so the control matches the page. */}
          {values.subject && !subjects.some((s) => s.subject === values.subject) && (
            <option value={values.subject}>{values.subject.replace(/-/g, " ")} — no bank yet</option>
          )}
          {subjects.map((s) => (
            <option key={`${s.class}/${s.subject}`} value={s.subject}>
              {s.subjectName}{values.classId ? "" : ` (${CLASSES.find((c) => c.id === s.class)?.label})`} · {s.questions}
            </option>
          ))}
        </select>

        <label className="sr-only" htmlFor="qb-board">Board</label>
        <select id="qb-board" className={select} value={values.board ?? ""} onChange={(e) => set({ board: e.target.value })} disabled={options.boards.length === 0}>
          <option value="">All boards</option>
          {options.boards.map((b) => (
            <option key={b} value={b}>{getBoard(b)?.name ?? b}</option>
          ))}
        </select>

        <label className="sr-only" htmlFor="qb-chapter">Chapter</label>
        <select id="qb-chapter" className={select} value={values.chapter ?? ""} onChange={(e) => set({ chapter: e.target.value })} disabled={options.chapters.length === 0}>
          <option value="">{options.chapters.length ? "All chapters" : "Pick a subject for chapters"}</option>
          {options.chapters.map((c) => (
            <option key={c.slug} value={c.slug}>{c.number ? `${c.number}. ` : ""}{c.name}</option>
          ))}
        </select>

        <label className="sr-only" htmlFor="qb-type">Question type</label>
        <select id="qb-type" className={select} value={values.type ?? ""} onChange={(e) => set({ type: e.target.value })}>
          <option value="">All types</option>
          {(Object.keys(TYPE_LABELS) as QuestionType[]).map((t) => (
            <option key={t} value={t}>{TYPE_LABELS[t]}</option>
          ))}
        </select>

        <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm">
          <Search size={16} className="text-gray-400" />
          <input
            aria-label="Search question text"
            defaultValue={values.q ?? ""}
            onChange={(e) => {
              const q = e.target.value.trim();
              if (searchTimer.current) clearTimeout(searchTimer.current);
              searchTimer.current = setTimeout(() => set({ q }), 300);
            }}
            onKeyDown={(e) => { if (e.key === "Enter") { if (searchTimer.current) clearTimeout(searchTimer.current); set({ q: (e.target as HTMLInputElement).value.trim() }); } }}
            placeholder="Search question text…"
            className="w-full outline-none"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800">
          <input
            type="checkbox"
            checked={values.repeatedOnly}
            onChange={(e) => set({ repeated: e.target.checked ? "1" : undefined })}
            className="h-4 w-4 accent-[#2f855a]"
          />
          Recorded in 2+ papers
        </label>
      </div>
    </div>
  );
}
