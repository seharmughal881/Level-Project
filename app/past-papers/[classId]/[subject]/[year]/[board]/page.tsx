import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, ExternalLink, Printer, ArrowLeft } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeading from "@/components/papers/PageHeading";
import SolvedList from "@/components/papers/SolvedList";
import PaperScanViewer from "@/components/papers/PaperScanViewer";
import PaperActions from "@/components/student/PaperActions";
import SavePaperButton from "@/components/offline/SavePaperButton";
import {
  findPaper,
  getBoard,
  getClass,
  getSubject,
  papersFor,
  parseClassId,
  paperFileName,
  paperKey,
  paperLabel,
  solvedFor,
  solvedForPaper,
  sourceName,
  viewerPath,
} from "@/lib/papers";

type Props = { params: Promise<{ classId: string; subject: string; year: string; board: string }> };

// Rendered on demand (thousands of papers); results are cached by Next.
export const dynamicParams = true;
export const revalidate = 86400;

async function resolve(params: Props["params"]) {
  const { classId, subject, year, board } = await params;
  const id = parseClassId(classId);
  const y = Number(year);
  if (!id || !Number.isInteger(y) || !getSubject(id, subject) || !getBoard(board)) return null;
  const paper = findPaper(id, subject, y, board);
  return paper ? { id, paper } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await resolve(params);
  if (!r) return {};
  return { title: `${paperLabel(r.paper)} past paper – PakTestPro`, description: `${paperLabel(r.paper)} – view online or download as PDF.` };
}

export default async function PaperPage({ params }: Props) {
  const r = await resolve(params);
  if (!r) notFound();
  const { id, paper } = r;
  const cls = getClass(id);
  const subj = getSubject(id, paper.subject)!;
  const board = getBoard(paper.board)!;
  const solved = solvedForPaper(solvedFor(id, paper.subject), paper);
  const siblings = papersFor(id, paper.subject).filter((p) => p.year === paper.year && p.board !== paper.board);
  const otherYears = [...new Set(papersFor(id, paper.subject).filter((p) => p.board === paper.board && p.year !== paper.year).map((p) => p.year))].sort((a, b) => b - a);
  const apiPdf = `/api/paper-pdf/${paper.class}/${paper.subject}/${paper.year}/${paper.board}`;

  return (
    <>
      <Navbar />
      <section className="w-full min-h-screen bg-white py-12 px-4">
        <PageHeading
          title={`${board.name} ${paper.year}`}
          accent={subj.name}
          subtitle={`${cls.label} class · ${cls.title}${subj.urdu ? ` · ${subj.urdu}` : ""}`}
          crumbs={[
            { href: "/past-papers", label: "Past Papers" },
            { href: `/past-papers/${id}`, label: cls.label },
            { href: `/past-papers/${id}/${subj.slug}`, label: subj.name },
            { href: viewerPath(paper), label: `${board.short} ${paper.year}` },
          ]}
        />

        <div className="max-w-5xl mx-auto">
          {/* actions */}
          <div className="rounded-2xl bg-[#E8F3EA] p-4 mb-8 flex flex-wrap items-center gap-3">
            <Link href={`/past-papers/${id}/${subj.slug}`} className="inline-flex items-center gap-1 text-sm text-gray-700 hover:text-[#2f855a]">
              <ArrowLeft size={16} /> All {subj.name} papers
            </Link>
            <span className="ml-auto flex flex-wrap gap-2">
              {paper.files && paper.files.length > 1 ? (
                paper.files.map((f, i) => (
                  <a key={f.url} href={f.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md bg-[#2f855a] text-white px-3 py-2 text-sm font-medium hover:bg-[#276749]">
                    <Download size={15} /> {f.label || `File ${i + 1}`}
                  </a>
                ))
              ) : (
                <a href={paper.url ?? apiPdf} target="_blank" rel="noopener noreferrer" download={paper.url ? undefined : paperFileName(paper)} className="inline-flex items-center gap-1 rounded-md bg-[#2f855a] text-white px-3 py-2 text-sm font-medium hover:bg-[#276749]">
                  <Download size={15} /> Download PDF
                </a>
              )}
              {paper.url && (
                <a href={paper.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md bg-white text-gray-700 border border-gray-200 px-3 py-2 text-sm font-medium hover:border-[#2f855a]">
                  <ExternalLink size={15} /> Open original
                </a>
              )}
              {!paper.url && (
                <a href={apiPdf} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md bg-white text-gray-700 border border-gray-200 px-3 py-2 text-sm font-medium hover:border-[#2f855a]">
                  <Printer size={15} /> Print
                </a>
              )}
              <SavePaperButton
                paperKey={paperKey(paper)}
                paper={{ class: paper.class, subject: paper.subject, year: paper.year, board: paper.board, url: paper.url, files: paper.files }}
                title={paperLabel(paper)}
                fileName={paperFileName(paper)}
              />
            </span>
            <PaperActions paperKey={paperKey(paper)} />
          </div>

          {/* document */}
          {paper.url ? (
            <div className="rounded-2xl overflow-hidden border border-gray-200 shadow-md bg-gray-50">
              <iframe src={paper.url} title={paperLabel(paper)} className="w-full h-[80vh]" />
            </div>
          ) : (
            <PaperScanViewer pages={paper.pages ?? []} title={paperLabel(paper)} />
          )}
          {paper.source && (
            <p className="mt-3 text-xs text-gray-400">
              Paper as published by the board; file hosted by {sourceName(paper.source)}.
              {paper.pages?.[0]?.page && (
                <> Source page: <a href={paper.pages[0].page} className="underline" target="_blank" rel="noopener noreferrer">ilmkidunya.com</a>.</>
              )}
            </p>
          )}

          <SolvedList solved={solved} heading={`Solved papers covering ${subj.name} ${paper.year}`} compact />

          {/* navigation */}
          {(siblings.length > 0 || otherYears.length > 0) && (
            <div className="mt-12 grid gap-8 md:grid-cols-2">
              {siblings.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-gray-700 mb-3">Other boards · {paper.year}</h3>
                  <div className="flex flex-wrap gap-2">
                    {siblings.map((p) => (
                      <Link key={p.board} href={viewerPath(p)} className="rounded-full border border-gray-200 px-3 py-1 text-xs hover:border-[#2f855a] hover:text-[#2f855a]">
                        {getBoard(p.board)?.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
              {otherYears.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-gray-700 mb-3">{board.name} · other years</h3>
                  <div className="flex flex-wrap gap-2">
                    {otherYears.map((y) => (
                      <Link key={y} href={viewerPath({ ...paper, year: y })} className="rounded-full border border-gray-200 px-3 py-1 text-xs hover:border-[#2f855a] hover:text-[#2f855a]">
                        {y}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
      <Footer />
    </>
  );
}
