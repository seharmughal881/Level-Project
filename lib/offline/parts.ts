// What "one paper" means when the manifest lists several files for it.
//
// Two different things share the `files` array. Most of the time it holds mirrors of a single
// document — a local copy plus the source link, or the same PDF under two names — and saving
// one of them saves the paper. For a handful of papers (English 2026 and the like) the board
// published the groups separately, and the array holds genuine parts: saving only the first
// would store "Group I · Objective" under the name of the whole paper.
//
// They are told apart by their labels: real parts are all labelled, and distinctly so. Mirrors
// always have an unlabelled entry or two entries sharing a label. Measured against the current
// manifest this splits 6 multi-part papers from 53 mirror sets, with nothing ambiguous left.
/** A file of a paper, with the same-origin URL it is saved and served from. */
export interface PaperPart {
  url: string;
  /** "Group I · Objective" and such; absent when the paper is a single document. */
  label?: string;
  /** Index into the paper's `files`, which is how the download route selects it. */
  index: number;
}

/** Structural, not the manifest's `Paper`: client components hold only these fields. */
interface PaperFileLike { url: string; label?: string }
interface PaperLike {
  class: number;
  subject: string;
  year: number;
  board: string;
  url?: string;
  files?: PaperFileLike[];
}

/** Whether this paper's files are separate parts rather than copies of one document. */
export function hasDistinctParts(paper: { files?: PaperFileLike[] }): boolean {
  const files = paper.files ?? [];
  if (files.length < 2) return false;
  const labels = files.map((f) => f.label).filter(Boolean) as string[];
  return labels.length === files.length && new Set(labels).size === files.length;
}

export const apiPdfBase = (p: Pick<PaperLike, "class" | "subject" | "year" | "board">) =>
  `/api/paper-pdf/${p.class}/${p.subject}/${p.year}/${p.board}`;

/**
 * Every file that has to be on the device for this paper to be complete offline, each as a
 * same-origin URL. Local files are used directly; everything else goes through the site's own
 * route, which streams the source or binds the scans into one PDF.
 */
export function offlineParts(paper: PaperLike): PaperPart[] {
  const base = apiPdfBase(paper);
  if (hasDistinctParts(paper)) {
    return paper.files!.map((f, index) => ({
      url: f.url.startsWith("/") ? f.url : `${base}?offline=1&file=${index}`,
      label: f.label,
      index,
    }));
  }
  const url = paper.url?.startsWith("/") ? paper.url : `${base}?offline=1`;
  return [{ url, index: 0 }];
}
