"use client";

// The question navigator: one square per question, coloured by its state, exactly like the
// palettes students see in NTS and board-style computer tests.
import type { MockQuestion } from "@/lib/mocks/types";

export type PaletteState = "answered" | "marked" | "answered-marked" | "unseen" | "skipped";

export function stateOf(q: MockQuestion, answers: Record<string, string | undefined>, marked: Set<string>, seen: Set<string>): PaletteState {
  const answered = !!answers[q.id];
  const flag = marked.has(q.id);
  if (answered && flag) return "answered-marked";
  if (answered) return "answered";
  if (flag) return "marked";
  return seen.has(q.id) ? "skipped" : "unseen";
}

const STYLES: Record<PaletteState, string> = {
  answered: "bg-[#2f855a] text-white border-[#2f855a]",
  "answered-marked": "bg-[#2f855a] text-white border-purple-500 ring-2 ring-purple-300",
  marked: "bg-purple-100 text-purple-800 border-purple-400",
  skipped: "bg-amber-50 text-amber-800 border-amber-300",
  unseen: "bg-white text-gray-600 border-gray-300",
};

export const LEGEND: { state: PaletteState; label: string }[] = [
  { state: "answered", label: "Answered" },
  { state: "marked", label: "Marked for review" },
  { state: "answered-marked", label: "Answered & marked" },
  { state: "skipped", label: "Seen, not answered" },
  { state: "unseen", label: "Not visited" },
];

export default function Palette({
  questions,
  current,
  answers,
  marked,
  seen,
  onJump,
}: {
  questions: MockQuestion[];
  current: number;
  answers: Record<string, string | undefined>;
  marked: Set<string>;
  seen: Set<string>;
  onJump: (index: number) => void;
}) {
  return (
    <div>
      <div className="grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-5">
        {questions.map((q, i) => {
          const state = stateOf(q, answers, marked, seen);
          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onJump(i)}
              aria-label={`Question ${i + 1}: ${LEGEND.find((l) => l.state === state)?.label}`}
              aria-current={i === current ? "true" : undefined}
              className={`h-9 rounded-lg border text-xs font-bold transition hover:opacity-90 ${STYLES[state]} ${
                i === current ? "outline outline-2 outline-offset-1 outline-gray-900" : ""
              }`}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <ul className="mt-4 space-y-1.5">
        {LEGEND.map((l) => (
          <li key={l.state} className="flex items-center gap-2 text-[11px] text-gray-600">
            <span className={`inline-block h-3.5 w-3.5 rounded border ${STYLES[l.state]}`} aria-hidden />
            {l.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
