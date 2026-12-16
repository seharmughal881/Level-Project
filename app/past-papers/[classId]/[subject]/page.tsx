import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeading from "@/components/papers/PageHeading";
import PaperBrowser from "@/components/papers/PaperBrowser";
import { CLASSES, SUBJECTS, FIRST_YEAR, LAST_YEAR, getClass, getSubject, parseClassId, papersFor } from "@/lib/papers";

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
    title: `${getClass(id).label} ${s.name} Past Papers ${FIRST_YEAR}–${LAST_YEAR} – PakTestPro`,
    description: `${getClass(id).label} class ${s.name} past papers of Lahore, Gujranwala, Faisalabad, Multan, Sargodha, Rawalpindi, Bahawalpur, D.G. Khan and Sahiwal boards.`,
  };
}

export default async function SubjectPage({ params }: Props) {
  const { classId, subject } = await params;
  const id = parseClassId(classId);
  const s = id ? getSubject(id, subject) : undefined;
  if (!id || !s) notFound();
  const cls = getClass(id);
  const papers = papersFor(id, s.slug);

  return (
    <>
      <Navbar />
      <section className="w-full min-h-screen bg-white py-12 px-4">
        <PageHeading
          title="Past"
          accent="Papers"
          subtitle={`${cls.label} · ${s.name}${s.urdu ? ` · ${s.urdu}` : ""}`}
          crumbs={[
            { href: "/past-papers", label: "Past Papers" },
            { href: `/past-papers/${id}`, label: cls.label },
            { href: `/past-papers/${id}/${s.slug}`, label: s.name },
          ]}
        />
        <PaperBrowser classId={id} subject={s.slug} subjectName={s.name} papers={papers} />
      </section>
      <Footer />
    </>
  );
}
