import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeading from "@/components/papers/PageHeading";
import EvidenceNotice from "@/components/questions/EvidenceNotice";
import QuestionFilters from "@/components/questions/QuestionFilters";
import QuestionList from "@/components/questions/QuestionList";
import TopicFrequencyTable from "@/components/questions/TopicFrequencyTable";
import { CLASSES, getSubject, parseClassId, type ClassId } from "@/lib/papers/taxonomy";
import {
  allBanks,
  boardsIn,
  byFrequency,
  chaptersFor,
  coverage,
  queryQuestions,
  summarize,
  topicFrequency,
  type QuestionType,
} from "@/lib/questions";

type Search = Promise<Record<string, string | string[] | undefined>>;

export const metadata: Metadata = {
  title: "Repeated Questions & Important Topics – Punjab Board Past Papers | PakTestPro",
  description:
    "Questions recorded more than once in Punjab Board past papers, with the board, year and question number of every appearance, and topic frequency per chapter. An analysis of papers already taken — not an exam prediction.",
};

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const TYPES: QuestionType[] = ["mcq", "short", "long"];

export default async function RepeatedQuestionsPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const classId = (parseClassId(one(sp.class) ?? "") ?? undefined) as ClassId | undefined;
  const subject = one(sp.subject) || undefined;
  const board = one(sp.board) || undefined;
  const chapter = one(sp.chapter) || undefined;
  const typeParam = one(sp.type);
  const type = TYPES.includes(typeParam as QuestionType) ? (typeParam as QuestionType) : undefined;
  const repeatedOnly = one(sp.repeated) === "1";
  const q = one(sp.q) || undefined;
  const savedOnly = one(sp.saved) === "1";

  const banks = coverage();
  // A subject the bank does not cover must narrow the result to nothing, never widen it back to
  // the whole class: showing other subjects' questions under a subject filter would be a lie.
  const bankedSubject = !!subject && banks.some((b) => b.subject === subject && (!classId || b.class === classId));
  const validSubject = subject;

  const questions = queryQuestions({
    classId,
    subject: validSubject,
    board,
    chapter,
    type,
    text: q,
    minAppearances: repeatedOnly ? 2 : undefined,
  }).slice().sort(byFrequency);

  // Filter options describe the current scope, so a board with no record is never offered.
  const scope = queryQuestions({ classId, subject: validSubject });
  const chapters = chaptersFor(classId, validSubject);
  const summary = summarize(questions);
  const topics = topicFrequency(questions, chapters);

  const statuses = [
    ...new Set(
      allBanks()
        .filter((b) => (!classId || b.class === classId) && (!validSubject || b.subject === validSubject))
        .map((b) => b.status),
    ),
  ];
  const scopeBanks = allBanks().filter((b) => (!classId || b.class === classId) && (!validSubject || b.subject === validSubject));

  const subtitle = [
    classId ? CLASSES.find((c) => c.id === classId)?.label : "All classes",
    validSubject
      ? banks.find((b) => b.subject === validSubject && (!classId || b.class === classId))?.subjectName ?? validSubject
      : "all subjects with a question bank",
  ].join(" · ");

  return (
    <>
      <Navbar />
      <section className="w-full min-h-screen bg-white px-4 py-12">
        <PageHeading
          title="Repeated Questions &"
          accent="Important Topics"
          subtitle={subtitle}
          crumbs={[
            { href: "/past-papers", label: "Past Papers" },
            { href: "/repeated-questions", label: "Repeated Questions" },
          ]}
        />

        <EvidenceNotice statuses={statuses} verifiedAppearances={summary.verifiedAppearances} appearances={summary.appearances} />

        {validSubject && !bankedSubject && (
          <div role="note" className="mx-auto mb-8 max-w-5xl rounded-xl border border-gray-300 bg-gray-50 p-4 text-sm text-gray-700">
            No question bank has been curated for{" "}
            <strong>
              {classId ? `${CLASSES.find((c) => c.id === classId)?.label} ` : ""}
              {getSubject(classId ?? 9, validSubject)?.name ?? validSubject}
            </strong>{" "}
            yet, so there is nothing to show. Its past papers are all in the{" "}
            <Link href={classId ? `/past-papers/${classId}/${validSubject}` : "/past-papers"} className="font-semibold text-[#2f855a] underline">
              archive
            </Link>
            ; only the question-level records are missing.
          </div>
        )}

        <QuestionFilters
          options={{ coverage: banks, boards: boardsIn(scope), chapters }}
          values={{ classId, subject: validSubject, board, chapter, type, repeatedOnly, q }}
        />

        <dl className="mx-auto mb-8 grid max-w-5xl grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Questions", value: summary.questions },
            { label: "Appearance records", value: summary.appearances },
            { label: "Recorded in 2+ papers", value: summary.repeated },
            { label: "Checked against papers", value: summary.verifiedAppearances },
          ].map((s) => (
            <div key={s.label} className="rounded-xl border border-gray-200 bg-white p-4 text-center shadow-sm">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{s.label}</dt>
              <dd className="mt-1 text-2xl font-black text-[#2f855a]">{s.value}</dd>
            </div>
          ))}
        </dl>

        <TopicFrequencyTable rows={topics} />

        <QuestionList questions={questions} chapters={chapters} initialSavedOnly={savedOnly} />

        <section className="mx-auto mt-12 max-w-5xl rounded-2xl border border-gray-200 bg-gray-50 p-5">
          <h2 className="text-base font-semibold text-gray-900">What the bank covers so far</h2>
          <p className="mt-1 text-xs text-gray-500">
            The bank is curated subject by subject. A class or subject not listed here simply has no questions
            recorded yet — that is not a statement about its papers, which are all in the archive.
          </p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {scopeBanks.length === 0 && <li className="text-sm text-gray-600">No bank matches this filter.</li>}
            {allBanks().map((b) => {
              const cls = CLASSES.find((c) => c.id === b.class);
              const subjectName = getSubject(b.class, b.subject)?.name ?? b.subject;
              const records = b.questions.reduce((n, x) => n + x.appearanceCount, 0);
              return (
                <li key={`${b.class}/${b.subject}`} className="flex items-baseline justify-between gap-3 rounded-lg bg-white px-3 py-2 text-sm shadow-sm">
                  <Link href={`/repeated-questions?class=${b.class}&subject=${b.subject}`} className="font-semibold text-gray-900 hover:text-[#2f855a]">
                    {cls?.label} {subjectName}
                  </Link>
                  <span className="text-xs text-gray-500">
                    {b.questions.length} questions · {records} records ·{" "}
                    <span className={b.status === "curated" ? "text-emerald-700" : "text-amber-700"}>{b.status}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-xs text-gray-500">
            Curators: see <code className="rounded bg-white px-1 py-0.5">scripts/sources/questions/README.md</code> for how a
            question and its appearance records are added, and how a bank moves from <em>sample</em> to <em>curated</em>.
          </p>
        </section>
      </section>
      <Footer />
    </>
  );
}
