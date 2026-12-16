import { notFound } from "next/navigation";
import PaperBuilder from "@/components/papers/PaperBuilder";
import { CLASSES, SUBJECTS, getClass, getSubject, parseClassId, papersFor } from "@/lib/papers";

type Props = { params: Promise<{ classId: string; subject: string }> };

export function generateStaticParams() {
  return CLASSES.flatMap((c) => SUBJECTS[c.id].map((s) => ({ classId: String(c.id), subject: s.slug })));
}

export default async function GeneratePage({ params }: Props) {
  const { classId, subject } = await params;
  const id = parseClassId(classId);
  const s = id ? getSubject(id, subject) : undefined;
  if (!id || !s) notFound();
  return <PaperBuilder classId={id} classLabel={getClass(id).label} subject={s.slug} subjectName={s.name} papers={papersFor(id, s.slug)} />;
}
