import { NextResponse } from "next/server";
import { findPaper, parseClassId, getBoard, paperFileName, paperLabel } from "@/lib/papers";
import { jpegInfo, jpegsToPdf } from "@/lib/papers/pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_IMAGE_HOSTS = new Set(["pastpapers.ilmkidunya.com"]);
/** Hosts whose PDFs this route will stream. Keeping the list closed stops it being an open proxy. */
const ALLOWED_PDF_HOSTS = new Set(["www.ustad360.com", "ustad360.com", "pastpapers.ilmkidunya.com"]);

/** How long the source has to start answering. Only the wait for headers is bounded — see below. */
const UPSTREAM_HEADERS_TIMEOUT_MS = 30_000;
/** No board paper is anywhere near this large; past it, something is wrong at the source. */
const MAX_PDF_BYTES = 40 * 1024 * 1024;

const allowedHost = (url: string) => {
  try { return ALLOWED_PDF_HOSTS.has(new URL(url).host); } catch { return false; }
};

/**
 * Passes the body through while counting it, and fails the stream past the cap. Without this a
 * source that answers with something enormous would be relayed in full.
 */
function capped(body: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  let seen = 0;
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        seen += chunk.byteLength;
        if (seen > MAX_PDF_BYTES) controller.error(new Error("source file exceeds the size limit"));
        else controller.enqueue(chunk);
      },
    }),
  );
}

type Ctx = { params: Promise<{ classId: string; subject: string; year: string; board: string }> };

/**
 * Always answers with a PDF for one paper:
 *  - a paper with a single PDF file → redirect to it;
 *  - a paper with several PDF files (Group I / II) → redirect to the first (the viewer page lists all);
 *  - a scanned paper → the scan images are fetched from the source and bound into one PDF here.
 *
 * With `?offline=1` it never redirects: a source PDF is streamed through this origin instead.
 * That is what lets the download manager read the bytes and store them — a cross-origin file
 * fetched directly is opaque to the page, so it could not be saved for offline use. The body is
 * piped, not buffered, so a 4 MB paper does not sit in this server's memory.
 *
 * `?file=<n>` selects one of the paper's files, for the few papers the board published as
 * separate groups. It indexes this paper's own manifest entry, so it cannot name a URL of its
 * own choosing; see lib/offline/parts.ts for which papers have genuine parts.
 */
export async function GET(_req: Request, { params }: Ctx) {
  const { classId, subject, year, board } = await params;
  const id = parseClassId(classId);
  const y = Number(year);
  if (!id || !Number.isInteger(y) || !getBoard(board)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const paper = findPaper(id, subject, y, board);
  if (!paper) return NextResponse.json({ error: "not found" }, { status: 404 });

  const query = new URL(_req.url).searchParams;
  const offline = query.get("offline") === "1";

  // `file` selects one part of a paper the board published in several (Group I / II, objective
  // and subjective). It is an index into this paper's own files, never a URL, so it cannot name
  // anything the manifest does not already list.
  const fileParam = query.get("file");
  let target = paper.url;
  let partLabel: string | undefined;
  if (fileParam !== null) {
    const idx = Number(fileParam);
    const file = Number.isInteger(idx) && idx >= 0 ? paper.files?.[idx] : undefined;
    if (!file) return NextResponse.json({ error: "no such file for this paper" }, { status: 404 });
    target = file.url;
    partLabel = file.label;
  }

  const fileName = partLabel
    ? paperFileName(paper).replace(/\.pdf$/, `_${partLabel.replace(/[^\w]+/g, "_").replace(/^_|_$/g, "")}.pdf`)
    : paperFileName(paper);

  if (target && offline && !target.startsWith("/")) {
    if (!allowedHost(target)) return NextResponse.json({ error: "pdf host not allowed" }, { status: 502 });

    // Only the wait for headers is bounded. The body is deliberately not on a timer: it is read
    // at the speed the student's phone drains it, and a 4 MB paper over a 2G link legitimately
    // takes many minutes. Runaway bodies are handled by the byte cap instead.
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), UPSTREAM_HEADERS_TIMEOUT_MS);
    let upstream: Response;
    try {
      upstream = await fetch(target, { headers: { "user-agent": "Mozilla/5.0 PakTestPro" }, cache: "no-store", signal: abort.signal });
    } catch {
      return NextResponse.json({ error: "the source did not respond in time" }, { status: 504 });
    } finally {
      clearTimeout(timer);
    }

    // A redirect is followed by fetch, so the host that actually served the bytes is only known
    // now. Checking the initial URL alone would let a source redirect this proxy anywhere.
    if (!allowedHost(upstream.url || target)) return NextResponse.json({ error: "pdf host not allowed" }, { status: 502 });
    if (!upstream.ok || !upstream.body) return NextResponse.json({ error: `source returned ${upstream.status}` }, { status: 502 });

    const declared = Number(upstream.headers.get("content-length") || 0);
    if (declared > MAX_PDF_BYTES) return NextResponse.json({ error: "source file exceeds the size limit" }, { status: 502 });

    // A content-length only describes the body we are about to send when nothing was encoded on
    // the way: fetch decompresses transparently, so a compressed length would be a lie here.
    const length = upstream.headers.get("content-encoding") ? null : upstream.headers.get("content-length");

    return new NextResponse(capped(upstream.body), {
      headers: {
        "content-type": "application/pdf",
        ...(length ? { "content-length": length } : {}),
        "content-disposition": `inline; filename="${fileName}"`,
        "cache-control": "public, max-age=86400",
      },
    });
  }

  if (target) return NextResponse.redirect(new URL(target, _req.url), 302);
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
      // Stated explicitly so a download can be shown as a percentage rather than a byte count.
      "content-length": String(pdf.length),
      "content-disposition": `inline; filename="${paperFileName(paper)}"`,
      "cache-control": "public, max-age=86400, s-maxage=604800",
    },
  });
}
