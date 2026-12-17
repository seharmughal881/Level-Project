import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeading from "@/components/papers/PageHeading";
import MockExam from "@/components/mock/MockExam";
import { CLASSES, SUBJECTS, getClass, getSubject, parseClassId } from "@/lib/papers/taxonomy";
import { questionsFor } from "@/lib/mocks";

type Props = { params: Promise<{ classId: string; subject: string }> };

export function generateStaticParams() {
  return CLASSES.flatMap((c) => SUBJECTS[c.id].map((s) => ({ classId: String(c.id), subject: s.slug })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { classId, subject } = await params;
  const id = parseClassId(classId);
  const s = id ? getSubject(id, subject) : undefined;
  if (!id || !s) return {};
  return {
    title: `${getClass(id).label} ${s.name} Mock Test – PakTestPro`,
    description: `Attempt a timed, board-pattern ${s.name} MCQ mock examination for ${getClass(id).label} class and get an instant result with chapter-wise performance.`,
  };
}

export default async function MockSubjectPage({ params }: Props) {
  const { classId, subject } = await params;
  const id = parseClassId(classId);
  const s = id ? getSubject(id, subject) : undefined;
  if (!id || !s) notFound();
  const cls = getClass(id);

  // Only this subject's questions reach the browser: the exam is built and graded on the device
  // so a result appears the instant the paper is submitted, even offline.
  const questions = questionsFor(id, s.slug);

  return (
    <>
      <Navbar />
      <section className="w-full min-h-screen bg-white py-12 px-4">
        <PageHeading
          title="Mock"
          accent="Test"
          subtitle={`${cls.label} · ${s.name}${s.urdu ? ` · ${s.urdu}` : ""}`}
          crumbs={[
            { href: "/mock-tests", label: "Mock Tests" },
            { href: `/mock-tests/${id}`, label: cls.label },
            { href: `/mock-tests/${id}/${s.slug}`, label: s.name },
          ]}
        />

        {questions.length === 0 ? (
          <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-6 text-center">
            <p className="text-sm font-semibold text-gray-800">No MCQs for {cls.label} {s.name} yet</p>
            <p className="mt-1 text-xs text-gray-600">
              This bank is written by hand, chapter by chapter, and this subject has not been curated yet. Until then,
              practise from the{" "}
              <Link href={`/past-papers/${id}/${s.slug}`} className="font-semibold text-[#2f855a] hover:underline">
                {s.name} past papers
              </Link>
              .
            </p>
            <Link href={`/mock-tests/${id}`} className="mt-4 inline-block rounded-lg bg-[#2f855a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#276749]">
              Choose another subject
            </Link>
          </div>
        ) : (
          <MockExam classId={id} subject={s.slug} subjectName={s.name} questions={questions} />
        )}
      </section>
      <Footer />
    </>
  );
}
