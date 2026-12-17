import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeading from "@/components/papers/PageHeading";
import { CLASSES, BOARDS, paperCount, pdfCount, solvedCount, totalPaperCount, yearRange } from "@/lib/papers";

const [FIRST_YEAR, LAST_YEAR] = yearRange();

export const metadata: Metadata = {
  title: "Past Papers – PakTestPro",
  description: `Punjab board past papers ${FIRST_YEAR}–${LAST_YEAR} with solved papers for 9th, 10th, 11th and 12th class, all ${BOARDS.length} boards.`,
};

export default function PastPapersIndex() {
  const total = totalPaperCount();
  return (
    <>
      <Navbar />
      <section className="w-full min-h-screen bg-white py-16 px-4">
        <PageHeading
          title="Past"
          accent="Papers"
          subtitle={`${FIRST_YEAR} – ${LAST_YEAR} · ${BOARDS.length} Punjab boards · ${total.toLocaleString()} papers online`}
        />

        <div className="flex flex-wrap justify-center gap-8">
          {CLASSES.map((c) => {
            const count = paperCount(c.id);
            return (
              <Link
                key={c.id}
                href={`/past-papers/${c.id}`}
                className={`group relative flex flex-col items-center justify-center w-[260px] h-[110px] rounded-2xl bg-gradient-to-r ${c.gradient} shadow-lg hover:scale-105 transition-transform`}
              >
                <span className="text-2xl font-bold text-black">{c.label.toUpperCase()}</span>
                <span className="text-xs font-medium text-black/70 mt-1">
                  {c.title} · {count.toLocaleString()} papers
                </span>
                <ArrowRight className="absolute right-6 w-7 h-7 text-white opacity-0 translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" />
              </Link>
            );
          })}
        </div>

        <div className="max-w-4xl mx-auto mt-16 grid grid-cols-2 sm:grid-cols-4 gap-4 text-center text-sm">
          <div className="rounded-xl bg-[#E8F3EA] p-4">
            <p className="text-2xl font-bold text-[#2f855a]">{LAST_YEAR - FIRST_YEAR + 1}</p>
            <p className="text-gray-600">Years ({FIRST_YEAR}–{LAST_YEAR})</p>
          </div>
          <div className="rounded-xl bg-[#E8F3EA] p-4">
            <p className="text-2xl font-bold text-[#2f855a]">{BOARDS.length}</p>
            <p className="text-gray-600">Punjab Boards</p>
          </div>
          <div className="rounded-xl bg-[#E8F3EA] p-4">
            <p className="text-2xl font-bold text-[#2f855a]">{total.toLocaleString()}</p>
            <p className="text-gray-600">Papers ({pdfCount().toLocaleString()} PDF)</p>
          </div>
          <div className="rounded-xl bg-indigo-50 p-4">
            <p className="text-2xl font-bold text-indigo-600">{solvedCount()}</p>
            <p className="text-gray-600">Solved compilations</p>
          </div>
        </div>
      </section>
      <Footer />
    </>
  );
}
