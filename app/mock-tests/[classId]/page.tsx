import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BookOpen, Layers } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeading from "@/components/papers/PageHeading";
import { groupSubjects } from "@/lib/papers/model";
import { CLASSES, getClass, getSubject, parseClassId } from "@/lib/papers/taxonomy";
import { EXAM_TYPES, examMinutes, fullLengthSubjects, questionCount, subjectsWithQuestions } from "@/lib/mocks";

type Props = { params: Promise<{ classId: string }> };

export function generateStaticParams() {
  return CLASSES.map((c) => ({ classId: String(c.id) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { classId } = await params;
  const id = parseClassId(classId);
  if (!id) return {};
  return {
    title: `${getClass(id).label} Class Mock Tests – PakTestPro`,
    description: `Timed online MCQ mock examinations for ${getClass(id).label} class (${getClass(id).title}) with instant result and subject performance.`,
  };
}

export default async function MockClassPage({ params }: Props) {
  const { classId } = await params;
  const id = parseClassId(classId);
  if (!id) notFound();
  const cls = getClass(id);
  const subjects = subjectsWithQuestions(id);

  return (
    <>
      <Navbar />
      <section className="w-full min-h-screen bg-white py-12 px-4">
        <PageHeading
          title="Mock"
          accent="Tests"
          subtitle={`${cls.label} · ${cls.title} · ${questionCount(id)} MCQs ready`}
          crumbs={[
            { href: "/mock-tests", label: "Mock Tests" },
            { href: `/mock-tests/${id}`, label: cls.label },
          ]}
        />

        <h2 className="mb-6 text-center text-lg font-bold text-gray-900">2 · Select your subject</h2>

        {subjects.length === 0 ? (
          <p className="mx-auto max-w-xl rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-6 text-center text-sm text-gray-600">
            The question bank for {cls.label} class is still being written. Meanwhile you can{" "}
            <Link href={`/past-papers/${id}`} className="font-semibold text-[#2f855a] hover:underline">
              practise from the past papers
            </Link>
            .
          </p>
        ) : (
          <div className="mx-auto max-w-5xl space-y-10">
            {groupSubjects(subjects).map(({ group, subjects: list }) => (
              <div key={group}>
                <h3 className="mb-4 text-sm font-bold uppercase tracking-wide text-gray-500">{group}</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {list.map((s) => (
                    <Link
                      key={s.slug}
                      href={`/mock-tests/${id}/${s.slug}`}
                      className="group flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition hover:border-[#2f855a] hover:shadow"
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E8F3EA] text-[#2f855a]">
                        <BookOpen size={18} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-gray-900">{s.name}</span>
                        <span className="block text-xs text-gray-500">
                          {s.count} MCQs · {s.chapters} chapters
                        </span>
                      </span>
                      <ArrowRight size={18} className="shrink-0 text-gray-300 transition group-hover:text-[#2f855a]" />
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <FullLengthCard classId={id} />

        <p className="mx-auto mt-12 max-w-2xl text-center text-xs text-gray-500">
          Subjects appear here as their question banks are curated. Every other {cls.label} subject is available as past
          papers in the{" "}
          <Link href={`/past-papers/${id}`} className="font-semibold text-[#2f855a] hover:underline">
            archive
          </Link>
          .
        </p>
      </section>
      <Footer />
    </>
  );
}

/**
 * The full-length paper: several subjects in one sitting. The engine already builds and grades
 * multi-subject papers (a `MockTest` is a list of sections), so what is missing is only the
 * curated depth — this card says exactly how far off it is rather than hiding the feature.
 */
function FullLengthCard({ classId }: { classId: 9 | 10 | 11 | 12 }) {
  const def = EXAM_TYPES.find((t) => t.slug === "full-length")!;
  const ready = fullLengthSubjects(classId);
  const names = ready.map((slug) => getSubject(classId, slug)?.name ?? slug);
  const perSubject = typeof def.size === "number" ? def.size : def.size[classId] ?? 0;

  return (
    <section className="mx-auto mt-12 max-w-3xl rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-gray-400 shadow-sm">
          <Layers size={18} />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-gray-900">
            Full-length mock paper <span className="ml-2 rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-gray-600">Coming next</span>
          </h3>
          <p className="mt-1 text-xs text-gray-600">
            {def.blurb} It will ask {perSubject} MCQs per subject in {examMinutes(def, classId)} minutes and report your
            performance subject by subject, using the same timer, palette and result screen as the tests above.
          </p>
          <p className="mt-2 text-xs text-gray-500">
            {names.length >= 2
              ? `Ready for ${names.join(", ")} — it opens once the curated banks for a full paper are in place.`
              : "It opens once at least two subjects of this class have deep enough question banks."}
          </p>
        </div>
      </div>
    </section>
  );
}
