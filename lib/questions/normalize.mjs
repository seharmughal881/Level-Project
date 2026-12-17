// Canonical question-text normalisation. Plain JS (JSDoc-typed) so the Next app and the Node
// build script share one implementation and repeat detection can never drift between them.
//
// What this does is purely LEXICAL: it strips numbering, punctuation, casing and Urdu/Arabic
// orthographic variants so that the *same* question written differently in two papers collapses
// to one fingerprint. It does NOT understand meaning. Two questions that mean the same thing but
// use different words ("Define osmosis" / "What is meant by osmosis?") get different fingerprints
// on purpose: the build script reports them as similarity candidates for a human to merge, and
// never merges them itself.

/** Arabic-Indic (٠-٩) and extended Arabic-Indic / Urdu (۰-۹) digits → ASCII. */
const DIGITS = {
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
  "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
};

/**
 * Arabic letters that Urdu typists and OCR output interchangeably. Mapping them to one form
 * stops "تعریف" vs "تعريف" (Arabic yeh vs Urdu yeh) from looking like two different questions.
 */
const LETTERS = {
  "ي": "ی", // ARABIC YEH → FARSI YEH
  "ى": "ی", // ALEF MAKSURA → FARSI YEH
  "ك": "ک", // ARABIC KAF → KEHEH
  "ه": "ہ", // ARABIC HEH → HEH GOAL (ھ, the do-chashmi heh, is left alone: it changes words)
  "ة": "ہ", // TEH MARBUTA → HEH GOAL
  "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", // hamza/madda alefs → ALEF
  "ؤ": "و", // WAW WITH HAMZA → WAW
  "ئ": "ی", // YEH WITH HAMZA → FARSI YEH
};

/** Harakat/diacritics and tatweel carry no lexical weight in exam text. */
const MARKS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;

/**
 * A leading "Q" marker with its number: "Q.1", "Q 3", "Question 5", "Q No. 2".
 * The number or the punctuation is required, so a question starting with the word "Quantity"
 * keeps its first letter.
 */
const Q_MARKER = /^q(?:uestion)?(?:\s*no)?(?:\s*[.\-:)]+\s*\d{0,2}|\s*\d{1,2})\s*[).\-:]*\s*/i;

/** A leading part label: "(iii)", "2.", "iv)", "(b)", "3-". */
const PART_LABEL = /^(?:\(\s*(?:\d{1,2}|[ivxlc]{1,5}|[a-h])\s*\)|(?:\d{1,2}|[ivxlc]{1,5}|[a-h])\s*[).\-:])\s*/i;

/** Function words whose presence or absence does not change which question is being asked. */
const STOPWORDS = new Set(["the", "a", "an"]);

/**
 * Normalise question text to its comparison form.
 * @param {string} raw
 * @returns {string} lowercase, label-free, punctuation-free, single-spaced text ("" if nothing is left)
 */
export function normalizeQuestionText(raw) {
  if (typeof raw !== "string") return "";
  let s = raw.normalize("NFKC");

  s = s.replace(MARKS, "");
  s = s.replace(/[٠-٩۰-۹]/g, (d) => DIGITS[d] ?? d);
  s = s.replace(/[آ-ئةكهىيٱ]/g, (c) => LETTERS[c] ?? c);
  s = s.toLowerCase();

  // Strip the question label from the front: one "Q.n" marker, then any stacked part labels,
  // so "Q.2 (iii) Define osmosis" and "Define osmosis" compare equal.
  s = s.replace(Q_MARKER, "").trimStart();
  for (let i = 0; i < 3; i++) {
    const next = s.replace(PART_LABEL, "").trimStart();
    if (next === s) break;
    s = next;
  }

  // Everything that is not a letter or a digit becomes a space. Exam text uses "/", "(", "-",
  // ":" and "؟" decoratively, so none of them should split a question into two different ones.
  s = s.replace(/[^\p{L}\p{N}]+/gu, " ").trim();

  const tokens = s.split(/\s+/).filter((t) => t && !STOPWORDS.has(t));
  return tokens.join(" ");
}

/**
 * Stable 32-bit FNV-1a hash of the normalised text, as a short base-36 string with the token
 * count appended. Used only as a bucket key — the build script still compares the normalised
 * text itself before merging two questions, so a hash collision cannot merge anything.
 * @param {string} raw
 * @returns {string} e.g. "k3f91x-7", or "" when the text normalises to nothing
 */
export function fingerprint(raw) {
  const norm = normalizeQuestionText(raw);
  if (!norm) return "";
  let h = 0x811c9dc5;
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${h.toString(36)}-${norm.split(" ").length}`;
}

/**
 * Distinct tokens of the normalised text.
 * @param {string} raw
 * @returns {Set<string>}
 */
export function tokenSet(raw) {
  const norm = normalizeQuestionText(raw);
  return new Set(norm ? norm.split(" ") : []);
}

/**
 * Sørensen–Dice overlap of two questions' token sets: 1 = same words, 0 = nothing in common.
 * Dice rather than Jaccard because exam rewordings mostly add or drop a few function words
 * ("Define neuron and name its types" / "Define a neuron and write the names of its types"),
 * which Jaccard punishes twice over.
 *
 * Used only to SURFACE possible duplicates for a curator to look at. Nothing in the pipeline
 * merges two questions on similarity: only identical normalised text merges them.
 * @param {string} a
 * @param {string} b
 * @returns {number} 0–1
 */
export function similarity(a, b) {
  const sa = tokenSet(a), sb = tokenSet(b);
  if (!sa.size || !sb.size) return 0;
  let shared = 0;
  for (const t of sa) if (sb.has(t)) shared++;
  return (2 * shared) / (sa.size + sb.size);
}

/** Pairs at or above this overlap are reported for human review by `npm run questions:check`. */
export const SIMILARITY_REVIEW_THRESHOLD = 0.7;
