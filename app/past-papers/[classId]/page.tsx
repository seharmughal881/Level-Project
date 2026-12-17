import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeading from "@/components/papers/PageHeading";
import { CLASSES, getClass, groupSubjects, parseClassId, paperCount, solvedCount, subjectsWithCounts } from "@/lib/papers";

const GRADIENTS = [
  "from-emerald-400 via-teal-300 to-green-500",
  "from-sky-400 via-cyan-300 to-blue-500",
  "from-indigo-400 via-blue-500 to-purple-500",
  "from-fuchsia-400 via-pink-400 to-rose-500",
  "from-amber-300 via-yellow-400 to-orange-400",
  "from-lime-400 to-emerald-500",
  "from-teal-400 via-cyan-400 to-sky-500",
  "from-violet-400 via-purple-400 to-fuchsia-500",
];

type Props = { params: Promise<{ classId: string }> };

export function generateStaticParams() {
  return CLASSES.map((c) => ({ classId: String(c.id) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = parseClassId((await params).classId);
  if (!id) return {};
  const c = getClass(id);
  return { title: `${c.label} Class Past Papers – PakTestPro`, description: `${c.title} past papers of all Punjab boards, subject wise.` };
}

export default async function ClassPage({ params }: Props) {
  const id = parseClassId((await params).classId);
  if (!id) notFound();
  const cls = getClass(id);
  const groups = groupSubjects(subjectsWithCounts(id));

  return (
    <>
      <Navbar />
      <section className="w-full min-h-screen bg-white py-16 px-4">
        <PageHeading
          title={`${cls.label} Class`}
          accent="Past Papers"
          subtitle={`${cls.title} · ${paperCount(id).toLocaleString()} papers · ${solvedCount(id)} solved compilations · choose a subject`}
          crumbs={[{ href: "/past-papers", label: "Past Papers" }, { href: `/past-papers/${id}`, label: cls.label }]}
        />

        <div className="max-w-6xl mx-auto space-y-12">
          {groups.map((g, gi) => (
            <div key={g.group}>
              <h2 className="text-lg font-semibold text-gray-700 mb-5 flex items-center gap-3">
                <span className="h-px flex-1 bg-gray-200" />
                {g.group}
                <span className="h-px flex-1 bg-gray-200" />
              </h2>
              <div className="flex flex-wrap justify-center gap-6">
                {g.subjects.map((s, i) => (
                  <Link
                    key={s.slug}
                    href={`/past-papers/${id}/${s.slug}`}
                    className={`group relative flex flex-col items-center justify-center w-[260px] h-[96px] px-10 rounded-2xl bg-gradient-to-r ${GRADIENTS[(gi * 3 + i) % GRADIENTS.length]} shadow-lg hover:scale-105 transition-transform`}
                  >
                    <span className="text-lg font-bold text-black text-center leading-tight">
                      {s.urdu ?? s.name.toUpperCase()}
                    </span>
                    {s.urdu && <span className="text-[11px] text-black/70">{s.name}</span>}
                    <span className={`absolute bottom-2 right-3 text-[11px] font-semibold rounded-full px-2 py-0.5 ${s.count ? "bg-white/70 text-gray-800" : "bg-black/10 text-black/50"}`}>
                      {s.count ? `${s.count} papers` : "coming soon"}
                    </span>
                    {s.solved > 0 && (
                      <span className="absolute bottom-2 left-3 text-[11px] font-semibold rounded-full px-2 py-0.5 bg-indigo-600/90 text-white">
                        {s.solved} solved
                      </span>
                    )}
                    <ArrowRight className="absolute left-3 top-3 w-6 h-6 text-white opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" />
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
      <Footer />
    </>
  );
}
