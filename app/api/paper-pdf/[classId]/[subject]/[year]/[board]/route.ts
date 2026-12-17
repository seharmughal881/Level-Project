import { NextResponse } from "next/server";
import { findPaper, parseClassId, getBoard, paperFileName, paperLabel } from "@/lib/papers";
import { jpegInfo, jpegsToPdf } from "@/lib/papers/pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_IMAGE_HOSTS = new Set(["pastpapers.ilmkidunya.com"]);

type Ctx = { params: Promise<{ classId: string; subject: string; year: string; board: string }> };

/**
 * Always answers with a PDF for one paper:
 *  - a paper with a single PDF file → redirect to it;
 *  - a paper with several PDF files (Group I / II) → redirect to the first (the viewer page lists all);
 *  - a scanned paper → the scan images are fetched from the source and bound into one PDF here.
 */
export async function GET(_req: Request, { params }: Ctx) {
  const { classId, subject, year, board } = await params;
  const id = parseClassId(classId);
  const y = Number(year);
  if (!id || !Number.isInteger(y) || !getBoard(board)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const paper = findPaper(id, subject, y, board);
  if (!paper) return NextResponse.json({ error: "not found" }, { status: 404 });

  if (paper.url) return NextResponse.redirect(new URL(paper.url, _req.url), 302);
  if (!paper.pages?.length) return NextResponse.json({ error: "no file" }, { status: 404 });

  const images = [];
  for (const page of paper.pages) {
    let host = "";
    try { host = new URL(page.image).host; } catch { /* ignore */ }
    if (!ALLOWED_IMAGE_HOSTS.has(host)) return NextResponse.json({ error: "image host not allowed" }, { status: 502 });
    const res = await fetch(page.image, { headers: { "user-agent": "Mozilla/5.0 PakTestPro" }, next: { revalidate: 60 * 60 * 24 } });
    if (!res.ok) return NextResponse.json({ error: `source returned ${res.status} for ${page.label}` }, { status: 502 });
    const buf = new Uint8Array(await res.arrayBuffer());
    try { images.push(jpegInfo(buf)); } catch { return NextResponse.json({ error: `unsupported image for ${page.label}` }, { status: 502 }); }
  }
  const pdf = jpegsToPdf(images, { title: paperLabel(paper), author: "Board of Intermediate & Secondary Education" });
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${paperFileName(paper)}"`,
      "cache-control": "public, max-age=86400, s-maxage=604800",
    },
  });
}
