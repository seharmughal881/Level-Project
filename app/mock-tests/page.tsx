import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Clock3, History, ListChecks, Timer } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeading from "@/components/papers/PageHeading";
import { CLASSES } from "@/lib/papers/taxonomy";
import { classesWithQuestions, curatedCount, fromPapersCount, questionCount, subjectsWithQuestions } from "@/lib/mocks";

export const metadata: Metadata = {
  title: "Online Mock Tests – PakTestPro",
  description:
    "Attempt timed, board-pattern MCQ mock examinations for 9th, 10th, 11th and 12th class. Instant result with marks, percentage, grade and subject performance.",
};

export default function MockTestsIndex() {
  const available = new Set(classesWithQuestions());
  const curated = curatedCount();
  // MCQs that came out of the provenance-tracked bank, once they carry a cited answer key.
  const fromPapers = fromPapersCount();

  return (
    <>
      <Navbar />
      <section className="w-full min-h-screen bg-white py-16 px-4">
        <PageHeading
          title="Online Mock"
          accent="Examinations"
          subtitle={`${curated.toLocaleString()} hand-checked MCQs${fromPapers ? ` + ${fromPapers.toLocaleString()} recorded from real papers` : ""} · timed board pattern · instant result with subject performance`}
          crumbs={[{ href: "/past-papers", label: "Past Papers" }, { href: "/mock-tests", label: "Mock Tests" }]}
        />

        <div className="mx-auto mb-12 grid max-w-4xl gap-4 sm:grid-cols-3">
          {[
            { icon: <Timer size={18} />, title: "Timed like the board", body: "12 MCQs in 15 minutes for matric, 17 in 20 minutes for intermediate." },
            { icon: <ListChecks size={18} />, title: "Navigate freely", body: "Mark questions for review, move back and forth, submit when ready." },
            { icon: <Clock3 size={18} />, title: "Instant result", body: "Marks, percentage, grade, time consumed and chapter-wise performance." },
          ].map((f) => (
            <div key={f.title} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F3EA] text-[#2f855a]">{f.icon}</span>
              <h2 className="mt-3 text-sm font-semibold text-gray-900">{f.title}</h2>
              <p className="mt-1 text-xs text-gray-600">{f.body}</p>
            </div>
          ))}
        </div>

        <h2 className="mb-6 text-center text-lg font-bold text-gray-900">1 · Select your class</h2>
        <div className="flex flex-wrap justify-center gap-8">
          {CLASSES.map((c) => {
            const count = questionCount(c.id);
            const subjects = subjectsWithQuestions(c.id).length;
            const ready = available.has(c.id);
            return ready ? (
              <Link
                key={c.id}
                href={`/mock-tests/${c.id}`}
                className={`group relative flex h-[110px] w-[260px] flex-col items-center justify-center rounded-2xl bg-gradient-to-r ${c.gradient} shadow-lg transition-transform hover:scale-105`}
              >
                <span className="text-2xl font-bold text-black">{c.label.toUpperCase()}</span>
                <span className="mt-1 text-xs font-medium text-black/70">
                  {subjects} subjects · {count} MCQs
                </span>
                <ArrowRight className="absolute right-6 h-7 w-7 text-white opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100 translate-x-2" />
              </Link>
            ) : (
              <div key={c.id} className="flex h-[110px] w-[260px] cursor-not-allowed flex-col items-center justify-center rounded-2xl bg-gray-100 text-center">
                <span className="text-2xl font-bold text-gray-400">{c.label.toUpperCase()}</span>
                <span className="mt-1 text-xs font-medium text-gray-400">Question bank in preparation</span>
              </div>
            );
          })}
        </div>

        <div className="mx-auto mt-12 flex max-w-4xl flex-wrap items-center justify-center gap-3">
          <Link
            href="/mock-tests/history"
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            <History size={16} /> My test history
          </Link>
          <Link href="/past-papers" className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            Browse past papers
          </Link>
        </div>

        <p className="mx-auto mt-10 max-w-3xl rounded-2xl bg-gray-50 p-5 text-center text-xs leading-relaxed text-gray-600">
          <strong className="font-semibold text-gray-800">How this question bank is built.</strong> Every MCQ here is
          written and verified by hand against the Punjab board syllabus for that class and chapter. The scanned and PDF
          past papers in the archive are <em>not</em> converted into interactive questions automatically — they stay
          papers you read, download and practise on paper. The one exception is tracked separately: a question recorded
          off a real paper in the{" "}
          <Link href="/repeated-questions" className="font-semibold text-[#2f855a] hover:underline">
            repeated-questions bank
          </Link>{" "}
          joins these tests only once it carries an answer key with a cited source — {fromPapers} do so far. The bank
          grows subject by subject, and the counts above show exactly what is ready today. Your attempts and results are
          stored on this device.
        </p>
      </section>
      <Footer />
    </>
  );
}
