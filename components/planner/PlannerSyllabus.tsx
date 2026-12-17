"use client";

// The syllabus: subjects → chapters → topics, and the completion state the schedule is built on.
//
// Chapter names are the student's own. Punjab Board textbooks differ by edition, so the planner
// never guesses them: paste the book's index, add them one by one, or generate numbered
// placeholders and rename them as you go.
import { useEffect, useMemo, useState } from "react";
import { BookOpen, ChevronDown, ChevronRight, FileText, ListChecks, Pencil, Plus, Trash2, Wand2 } from "lucide-react";
import type { StudyChapter, StudyTopic } from "@/lib/data";
import { loadIndex } from "@/lib/papers/search";
import { getBoard, type ClassId } from "@/lib/papers/taxonomy";
import { paperKey as keyOfPaper } from "@/lib/papers/model";
import { TOPIC_TEMPLATES, fmtMinutes, parseTopicLines, paperTopicTitle, subjectProgress, templateFor } from "@/lib/planner";
import { Bar, Card, EmptyState } from "@/components/student/ui";
import { Btn, Dialog, fieldClass } from "./parts";
import type { PlannerViewProps } from "./types";
import { useSubjectName } from "./useSubjectName";

type Filter = "all" | "pending" | "done";

export default function PlannerSyllabus({ data, actions, profile, run, busy }: PlannerViewProps) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [chapterDialog, setChapterDialog] = useState<string | null>(null);     // subject slug
  const [topicDialog, setTopicDialog] = useState<StudyChapter | null>(null);
  const [paperDialog, setPaperDialog] = useState<StudyChapter | null>(null);
  const [editChapter, setEditChapter] = useState<StudyChapter | null>(null);
  const [editTopic, setEditTopic] = useState<StudyTopic | null>(null);
  const subjectName = useSubjectName(profile.classId);

  const progress = subjectProgress(data);
  const q = query.trim().toLowerCase();
  const show = (t: StudyTopic) =>
    (filter === "all" || (filter === "done" ? t.status === "done" : t.status !== "done")) &&
    (!q || t.title.toLowerCase().includes(q));

  const isOpen = (id: string, fallback = false) => open[id] ?? fallback;
  const toggle = (id: string, fallback = false) => setOpen((o) => ({ ...o, [id]: !(o[id] ?? fallback) }));

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            className={`${fieldClass} max-w-xs flex-1`}
            placeholder="Search topics…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search topics"
          />
          <div className="flex gap-1">
            {(["all", "pending", "done"] as Filter[]).map((f) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize ${filter === f ? "bg-[#E8F3EA] text-[#2f855a]" : "text-gray-600 hover:bg-gray-50"}`}>
                {f}
              </button>
            ))}
          </div>
          <span className="ml-auto text-xs text-gray-500">
            {data.topics.filter((t) => t.status === "done").length}/{data.topics.length} topics done · {data.chapters.length} chapters
          </span>
        </div>
      </Card>

      {data.plan.subjects.length === 0 && (
        <Card><EmptyState icon={<BookOpen size={22} />} title="No subjects on this plan" body="Add the subjects you are preparing in settings, then rebuild the plan." cta={{ href: "/student/settings", label: "Open settings" }} /></Card>
      )}

      {progress.map((s) => {
        const chapters = data.chapters.filter((c) => c.subject === s.subject);
        const expanded = isOpen(s.subject, true);
        return (
          <section key={s.subject} className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
            <div className="flex items-center gap-3 p-4">
              <button type="button" onClick={() => toggle(s.subject, true)} aria-expanded={expanded} aria-label={`${expanded ? "Collapse" : "Expand"} ${subjectName(s.subject)}`} className="rounded-md p-1 text-gray-500 hover:bg-gray-100">
                {expanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
              </button>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-base font-semibold text-gray-900">{subjectName(s.subject)}</h3>
                <p className="text-xs text-gray-500">
                  {s.chapters} chapter{s.chapters === 1 ? "" : "s"} · {s.done}/{s.total} topics · {fmtMinutes(s.minutes - s.doneMinutes)} left
                </p>
              </div>
              <div className="hidden w-32 sm:block"><Bar percent={s.percent} tone={s.percent >= 70 ? "emerald" : s.percent >= 30 ? "sky" : "amber"} /></div>
              <span className="w-10 text-right text-sm font-bold text-gray-700">{s.percent}%</span>
            </div>

            {expanded && (
              <div className="border-t border-gray-100 bg-gray-50/60 p-4">
                {chapters.length === 0 ? (
                  <EmptyState
                    icon={<ListChecks size={22} />}
                    title={`No chapters in ${subjectName(s.subject)}`}
                    body="Paste the chapter list from your textbook index, or generate numbered placeholders and rename them."
                  />
                ) : (
                  <ul className="space-y-2">
                    {chapters.map((c) => {
                      const topics = data.topics.filter((t) => t.chapterId === c.id);
                      const shown = topics.filter(show);
                      if (q && shown.length === 0 && !c.name.toLowerCase().includes(q)) return null;
                      const done = topics.filter((t) => t.status === "done").length;
                      const chapterOpen = isOpen(c.id, !!q && shown.length > 0);
                      return (
                        <li key={c.id} className="rounded-xl border border-gray-200 bg-white">
                          <div className="flex items-center gap-2 p-3">
                            <button type="button" onClick={() => toggle(c.id, !!q && shown.length > 0)} aria-expanded={chapterOpen} className="rounded-md p-1 text-gray-500 hover:bg-gray-100" aria-label={`${chapterOpen ? "Collapse" : "Expand"} ${c.name}`}>
                              {chapterOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                            </button>
                            <p className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-800"><span className="text-gray-500">{c.number}.</span> {c.name}</p>
                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${topics.length && done === topics.length ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-600"}`}>{done}/{topics.length}</span>
                            <button type="button" onClick={() => setEditChapter(c)} aria-label={`Edit ${c.name}`} className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-700"><Pencil size={15} /></button>
                          </div>

                          {chapterOpen && (
                            <div className="border-t border-dashed border-gray-200 px-3 py-2">
                              {topics.length === 0 ? (
                                <p className="py-2 text-xs text-gray-500">No topics yet — a chapter is only scheduled through its topics.</p>
                              ) : (
                                <ul className="divide-y divide-gray-100">
                                  {shown.map((t) => (
                                    <li key={t.id} className="flex items-center gap-2.5 py-2">
                                      <button
                                        type="button"
                                        onClick={() => run(() => actions.toggleTopic(t), t.status === "done" ? "Marked as pending." : `Done — ${fmtMinutes(t.estimatedMinutes)} logged.`)}
                                        disabled={busy}
                                        aria-pressed={t.status === "done"}
                                        aria-label={`Mark ${t.title} as ${t.status === "done" ? "pending" : "done"}`}
                                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 text-[10px] font-black transition disabled:cursor-not-allowed disabled:opacity-60 ${t.status === "done" ? "border-[#2f855a] bg-[#2f855a] text-white" : "border-gray-300 text-transparent hover:border-[#2f855a]"}`}
                                      >✓</button>
                                      <span className={`min-w-0 flex-1 truncate text-sm ${t.status === "done" ? "text-gray-500 line-through" : "text-gray-800"}`}>
                                        {t.paperKey && <FileText size={13} className="mr-1 inline text-gray-500" aria-label="Past paper" />}
                                        {t.title}
                                      </span>
                                      <span className="shrink-0 text-xs text-gray-500">{fmtMinutes(t.estimatedMinutes)}</span>
                                      <button type="button" onClick={() => setEditTopic(t)} aria-label={`Edit ${t.title}`} className="shrink-0 rounded-md p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-700"><Pencil size={14} /></button>
                                    </li>
                                  ))}
                                  {shown.length === 0 && <li className="py-2 text-xs text-gray-500">No topics match this filter.</li>}
                                </ul>
                              )}
                              <div className="flex flex-wrap gap-2 py-2">
                                <Btn onClick={() => setTopicDialog(c)}><Plus size={15} /> Topics</Btn>
                                <Btn onClick={() => setPaperDialog(c)}><FileText size={15} /> Past papers</Btn>
                                {topics.length > done && (
                                  <Btn disabled={busy} onClick={() => run(() => actions.completeChapter(c.id), `${c.name} marked done.`)}>Mark chapter done</Btn>
                                )}
                                <Btn tone="danger" disabled={busy} onClick={() => run(() => actions.removeChapter(c), `${c.name} removed.`)}><Trash2 size={15} /> Chapter</Btn>
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="mt-3">
                  <Btn tone="primary" onClick={() => setChapterDialog(s.subject)}><Plus size={16} /> Add chapters to {subjectName(s.subject)}</Btn>
                </div>
              </div>
            )}
          </section>
        );
      })}

      {chapterDialog && (
        <ChapterDialog subject={chapterDialog} subjectName={subjectName(chapterDialog)} onClose={() => setChapterDialog(null)} actions={actions} run={run} busy={busy}
          onAdded={(subject) => setOpen((o) => ({ ...o, [subject]: true }))} />
      )}
      {topicDialog && (
        <TopicDialog chapter={topicDialog} defaultMinutes={data.plan.defaultTopicMinutes ?? 40} onClose={() => setTopicDialog(null)} actions={actions} run={run} busy={busy}
          onAdded={(id) => setOpen((o) => ({ ...o, [id]: true }))} />
      )}
      {paperDialog && profile.classId && (
        <PaperDialog chapter={paperDialog} classId={profile.classId} board={profile.board} onClose={() => setPaperDialog(null)} actions={actions} run={run} busy={busy} />
      )}
      {editChapter && (
        <EditChapterDialog chapter={editChapter} onClose={() => setEditChapter(null)} actions={actions} run={run} busy={busy} />
      )}
      {editTopic && (
        <EditTopicDialog topic={editTopic} onClose={() => setEditTopic(null)} actions={actions} run={run} busy={busy} />
      )}
    </div>
  );
}

function ChapterDialog({ subject, subjectName, onClose, actions, run, busy, onAdded }: {
  subject: string; subjectName: string; onClose: () => void; onAdded: (subject: string) => void;
  actions: PlannerViewProps["actions"]; run: PlannerViewProps["run"]; busy: boolean;
}) {
  const [text, setText] = useState("");
  const [count, setCount] = useState(0);
  return (
    <Dialog
      title={`Add chapters — ${subjectName}`}
      description="One chapter per line. A number at the start (“3. Dynamics”) is kept as the chapter number."
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn tone="primary" disabled={busy || (!text.trim() && !count)} onClick={() => {
            run(async () => {
              const n = text.trim() ? await actions.addChaptersFromText(subject, text) : await actions.addNumberedChapters(subject, count);
              onAdded(subject);
              return n;
            }, "Chapters added.");
            onClose();
          }}>Add chapters</Btn>
        </>
      }
    >
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-700">Chapter list</span>
        <textarea rows={7} className={fieldClass} value={text} onChange={(e) => setText(e.target.value)}
          placeholder={"1. Physical Quantities and Measurement\n2. Kinematics\n3. Dynamics"} />
      </label>
      <label className="mt-4 block">
        <span className="mb-1 block text-sm font-medium text-gray-700">…or generate numbered placeholders</span>
        <input type="number" min={1} max={60} className={fieldClass} value={count || ""} onChange={(e) => setCount(Number(e.target.value))} placeholder="e.g. 12" />
        <span className="mt-1 block text-xs text-gray-500">Creates “Chapter 1 … Chapter n” for renaming later. Used only when the list above is empty.</span>
      </label>
    </Dialog>
  );
}

function TopicDialog({ chapter, defaultMinutes, onClose, actions, run, busy, onAdded }: {
  chapter: StudyChapter; defaultMinutes: number; onClose: () => void; onAdded: (chapterId: string) => void;
  actions: PlannerViewProps["actions"]; run: PlannerViewProps["run"]; busy: boolean;
}) {
  const suggested = templateFor(chapter.subject);
  const [text, setText] = useState("");
  const [minutes, setMinutes] = useState(defaultMinutes);
  const [template, setTemplate] = useState(suggested);

  return (
    <Dialog
      title={`Add topics — ${chapter.name}`}
      description="A topic is one sitting's work. One per line, or start from a template."
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn tone="primary" disabled={busy || !text.trim()} onClick={() => {
            run(async () => { const n = await actions.addTopics(chapter, parseTopicLines(text), minutes); onAdded(chapter.id); return n; }, "Topics added.");
            onClose();
          }}>Add topics</Btn>
        </>
      }
    >
      <div className="mb-4 rounded-xl border border-gray-200 bg-gray-50 p-3">
        <span className="mb-1.5 block text-sm font-medium text-gray-700">Start from a template</span>
        <div className="flex flex-wrap gap-2">
          <select className={`${fieldClass} max-w-[14rem]`} value={template} onChange={(e) => setTemplate(e.target.value)}>
            {Object.keys(TOPIC_TEMPLATES).map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <Btn onClick={() => setText(TOPIC_TEMPLATES[template].join("\n"))}><Wand2 size={15} /> Fill</Btn>
        </div>
        <p className="mt-1.5 text-xs text-gray-500">These are study passes, not syllabus content, so they fit any board and edition.</p>
      </div>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-700">Topics</span>
        <textarea rows={7} className={fieldClass} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Read & understand the concepts\nExercise 2.1\nNumericals"} />
      </label>
      <label className="mt-4 block">
        <span className="mb-1 block text-sm font-medium text-gray-700">Minutes per topic</span>
        <input type="number" min={5} max={300} step={5} className={fieldClass} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
      </label>
    </Dialog>
  );
}

/** Adds "Solve the 2023 Lahore paper" topics, each linked to the paper in the viewer. */
function PaperDialog({ chapter, classId, board, onClose, actions, run, busy }: {
  chapter: StudyChapter; classId: ClassId; board?: string; onClose: () => void;
  actions: PlannerViewProps["actions"]; run: PlannerViewProps["run"]; busy: boolean;
}) {
  const [rows, setRows] = useState<[number, string, number, string, number][] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [minutes, setMinutes] = useState(120);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    loadIndex().then((r) => { if (alive) setRows(r as [number, string, number, string, number][]); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);

  const papers = useMemo(() => {
    if (!rows) return [];
    const mine = rows.filter((r) => r[0] === classId && r[1] === chapter.subject && (!board || r[3] === board));
    return mine
      .map((r) => ({ key: keyOfPaper({ class: r[0] as ClassId, subject: r[1], year: r[2], board: r[3] }), year: r[2], board: r[3] }))
      .sort((a, b) => b.year - a.year || a.board.localeCompare(b.board))
      .slice(0, 40);
  }, [rows, classId, chapter.subject, board]);

  return (
    <Dialog
      title="Add past papers as topics"
      description={`They are scheduled like any other topic, and each one links straight to the paper. Added to “${chapter.name}”.`}
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn tone="primary" disabled={busy || picked.length === 0} onClick={() => {
            const chosen = papers.filter((p) => picked.includes(p.key))
              .map((p) => ({ paperKey: p.key, title: paperTopicTitle(p.year, getBoard(p.board)?.name ?? p.board) }));
            run(() => actions.addPaperTopics(chapter, chosen, minutes), `${chosen.length} paper${chosen.length === 1 ? "" : "s"} added.`);
            onClose();
          }}>Add {picked.length || ""} paper{picked.length === 1 ? "" : "s"}</Btn>
        </>
      }
    >
      {failed ? (
        <p className="text-sm text-gray-600">The paper list could not be loaded. Check your connection and try again.</p>
      ) : !rows ? (
        <p className="text-sm text-gray-500">Loading papers…</p>
      ) : papers.length === 0 ? (
        <p className="text-sm text-gray-600">No papers are listed for this subject{board ? " and board" : ""} yet.</p>
      ) : (
        <>
          <div className="max-h-64 space-y-1 overflow-auto rounded-xl border border-gray-200 p-2">
            {papers.map((p) => (
              <label key={p.key} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-gray-50">
                <input type="checkbox" className="h-4 w-4 accent-[#2f855a]" checked={picked.includes(p.key)}
                  onChange={() => setPicked((s) => (s.includes(p.key) ? s.filter((k) => k !== p.key) : [...s, p.key]))} />
                <span className="text-sm text-gray-800">{p.year} · {getBoard(p.board)?.short ?? p.board}</span>
              </label>
            ))}
          </div>
          <label className="mt-4 block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Minutes per paper</span>
            <input type="number" min={30} max={300} step={15} className={fieldClass} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
            <span className="mt-1 block text-xs text-gray-500">A full paper under exam conditions usually takes two to three hours.</span>
          </label>
        </>
      )}
    </Dialog>
  );
}

function EditChapterDialog({ chapter, onClose, actions, run, busy }: { chapter: StudyChapter; onClose: () => void; actions: PlannerViewProps["actions"]; run: PlannerViewProps["run"]; busy: boolean }) {
  const [name, setName] = useState(chapter.name);
  const [number, setNumber] = useState(chapter.number);
  return (
    <Dialog
      title="Edit chapter"
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn tone="primary" disabled={busy || !name.trim()} onClick={() => { run(() => actions.renameChapter(chapter, name.trim(), Math.max(1, Math.round(number) || 1)), "Chapter updated."); onClose(); }}>Save</Btn>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Name</span>
          <input className={fieldClass} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Number</span>
          <input type="number" min={1} max={99} className={fieldClass} value={number} onChange={(e) => setNumber(Number(e.target.value))} />
        </label>
      </div>
      <p className="mt-3 text-xs text-gray-500">The number sets the order chapters are scheduled in.</p>
    </Dialog>
  );
}

function EditTopicDialog({ topic, onClose, actions, run, busy }: { topic: StudyTopic; onClose: () => void; actions: PlannerViewProps["actions"]; run: PlannerViewProps["run"]; busy: boolean }) {
  const [title, setTitle] = useState(topic.title);
  const [minutes, setMinutes] = useState(topic.estimatedMinutes);
  const [difficulty, setDifficulty] = useState<1 | 2 | 3>(topic.difficulty);
  return (
    <Dialog
      title="Edit topic"
      onClose={onClose}
      footer={
        <>
          <Btn tone="danger" disabled={busy} onClick={() => { run(() => actions.removeTopic(topic), "Topic removed."); onClose(); }}><Trash2 size={15} /> Delete</Btn>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn tone="primary" disabled={busy || !title.trim()} onClick={() => {
            run(() => actions.updateTopic(topic, { title: title.trim(), estimatedMinutes: Math.max(5, Math.round(minutes) || 40), difficulty }), "Topic updated.");
            onClose();
          }}>Save</Btn>
        </>
      }
    >
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-700">Title</span>
        <input className={fieldClass} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Estimated minutes</span>
          <input type="number" min={5} max={300} step={5} className={fieldClass} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Difficulty</span>
          <select className={fieldClass} value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value) as 1 | 2 | 3)}>
            <option value={1}>Easy</option><option value={2}>Normal</option><option value={3}>Hard</option>
          </select>
        </label>
      </div>
      <p className="mt-3 text-xs text-gray-500">Changing the estimate takes effect the next time you rebuild the plan.</p>
    </Dialog>
  );
}
