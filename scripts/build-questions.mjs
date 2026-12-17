#!/usr/bin/env node
/**
 * Question-bank ingestion pipeline → data/questions.json + data/question-stats.json
 *
 * Input: scripts/sources/questions/<class>-<subject>.json — hand-curated banks.
 *        See scripts/sources/questions/README.md for the authoring contract.
 *
 *   node scripts/build-questions.mjs           validate + write the manifests
 *   node scripts/build-questions.mjs --check   also report near-duplicate questions for review
 *   node scripts/build-questions.mjs --strict  treat warnings as errors
 *
 * Integrity rules this script enforces, because the site shows these numbers to students:
 *   1. Frequency is NEVER authored. A curator writes appearance records; the script counts them.
 *      A source file containing appearanceCount / verifiedCount / frequency / fingerprint is rejected.
 *   2. Every appearance must cite a paper that exists in data/papers.json. A record pointing at a
 *      paper the archive does not hold is an error, not a warning.
 *   3. Two questions are merged only when their normalised text is byte-identical. Merely similar
 *      questions are reported by --check for a human to decide on.
 *   4. A bank may call itself "curated" only if every one of its appearance records carries a
 *      verifiedAt date. Anything else stays "sample" and the site labels it unverified.
 */
import fs from "node:fs";
import path from "node:path";
import { loadTaxonomy, subjectSlug, ROOT } from "./lib/taxonomy.mjs";
import { fingerprint, normalizeQuestionText, similarity, SIMILARITY_REVIEW_THRESHOLD } from "../lib/questions/normalize.mjs";

const SOURCES = path.join(ROOT, "scripts", "sources", "questions");
const PAPERS = path.join(ROOT, "data", "papers.json");
const OUT = path.join(ROOT, "data", "questions.json");
const OUT_STATS = path.join(ROOT, "data", "question-stats.json");

const args = process.argv.slice(2);
const CHECK = args.includes("--check");
const STRICT = args.includes("--strict");
const T = loadTaxonomy();

const TYPES = ["mcq", "short", "long"];
const STATUSES = ["sample", "curated"];
/** Fields a curator must not write: they are counted, not claimed. */
const DERIVED = ["appearanceCount", "verifiedCount", "frequency", "fingerprint", "boards", "years", "repeated", "importance"];

let errors = 0, warnings = 0;
const bad = (where, msg) => { console.error(`✗ ${where}: ${msg}`); errors++; };
const warn = (where, msg) => { console.warn(`! ${where}: ${msg}`); warnings++; };

const isSlug = (s) => typeof s === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
const isIsoDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

function paperKeySet() {
  if (!fs.existsSync(PAPERS)) {
    console.error(`✗ ${path.relative(ROOT, PAPERS)} is missing. Run "npm run papers:build" first.`);
    process.exit(1);
  }
  const manifest = JSON.parse(fs.readFileSync(PAPERS, "utf8"));
  return new Set(manifest.papers.map((p) => `${p.class}/${p.subject}/${p.year}/${p.board}`));
}

/** Reject derived fields anywhere in a source object, at any depth. */
function assertNoDerived(where, obj) {
  for (const k of DERIVED) {
    if (Object.prototype.hasOwnProperty.call(obj, k)) {
      bad(where, `"${k}" is computed from the appearance records and must not be written by hand`);
    }
  }
}

function readBank(file, keys) {
  const where = path.basename(file);
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    bad(where, `not valid JSON (${e.message})`);
    return null;
  }
  assertNoDerived(where, raw);

  const classId = T.parseClassId(raw.class);
  if (!classId) { bad(where, `bad class "${raw.class}"`); return null; }
  const subject = subjectSlug(T, classId, raw.subject);
  if (!subject) { bad(where, `unknown subject "${raw.subject}" for class ${classId}`); return null; }

  const expected = `${classId}-${subject}.json`;
  if (path.basename(file) !== expected) warn(where, `file should be named ${expected}`);

  const status = raw.status ?? "sample";
  if (!STATUSES.includes(status)) { bad(where, `status must be one of ${STATUSES.join(" / ")}, got "${raw.status}"`); return null; }
  if (raw.updatedAt && !isIsoDate(raw.updatedAt)) bad(where, `updatedAt must be YYYY-MM-DD, got "${raw.updatedAt}"`);

  // ---- chapters & topics ----
  const chapters = [];
  const topicOwner = new Map(); // topic slug → chapter slug
  if (!Array.isArray(raw.chapters) || raw.chapters.length === 0) {
    bad(where, "chapters must be a non-empty array");
    return null;
  }
  for (const [i, c] of raw.chapters.entries()) {
    const cw = `${where} chapters[${i}]`;
    if (!isSlug(c.slug)) { bad(cw, `slug must be kebab-case, got "${c.slug}"`); continue; }
    if (chapters.some((x) => x.slug === c.slug)) { bad(cw, `duplicate chapter slug "${c.slug}"`); continue; }
    if (typeof c.name !== "string" || !c.name.trim()) { bad(cw, "name is required"); continue; }
    if (c.number != null && !(Number.isInteger(c.number) && c.number > 0)) { bad(cw, `number must be a positive integer, got "${c.number}"`); continue; }
    const topics = [];
    if (!Array.isArray(c.topics) || c.topics.length === 0) { bad(cw, `chapter "${c.slug}" needs at least one topic`); continue; }
    for (const [j, t] of c.topics.entries()) {
      const tw = `${cw}.topics[${j}]`;
      if (!isSlug(t.slug)) { bad(tw, `slug must be kebab-case, got "${t.slug}"`); continue; }
      if (typeof t.name !== "string" || !t.name.trim()) { bad(tw, "name is required"); continue; }
      if (topicOwner.has(t.slug)) { bad(tw, `topic slug "${t.slug}" already used by chapter "${topicOwner.get(t.slug)}"`); continue; }
      topicOwner.set(t.slug, c.slug);
      topics.push({ slug: t.slug, name: t.name.trim() });
    }
    chapters.push({ slug: c.slug, ...(c.number != null ? { number: c.number } : {}), name: c.name.trim(), topics });
  }

  // ---- questions ----
  if (!Array.isArray(raw.questions)) { bad(where, "questions must be an array"); return null; }
  const questions = [];
  const seenIds = new Set();

  for (const [i, q] of raw.questions.entries()) {
    const qw = `${where} questions[${i}]${q?.id ? ` (${q.id})` : ""}`;
    if (!q || typeof q !== "object") { bad(qw, "must be an object"); continue; }
    assertNoDerived(qw, q);

    if (!TYPES.includes(q.type)) { bad(qw, `type must be one of ${TYPES.join(" / ")}, got "${q.type}"`); continue; }
    if (typeof q.text !== "string" || !q.text.trim()) { bad(qw, "text is required"); continue; }
    const norm = normalizeQuestionText(q.text);
    if (!norm) { bad(qw, "text normalises to nothing — it carries no words to compare"); continue; }
    if (q.textUrdu != null && (typeof q.textUrdu !== "string" || !q.textUrdu.trim())) { bad(qw, "textUrdu must be non-empty when present"); continue; }
    if (q.marks != null && !(Number.isInteger(q.marks) && q.marks > 0)) { bad(qw, `marks must be a positive integer, got "${q.marks}"`); continue; }

    if (!isSlug(q.chapter) || !chapters.some((c) => c.slug === q.chapter)) { bad(qw, `unknown chapter "${q.chapter}"`); continue; }
    if (!Array.isArray(q.topics) || q.topics.length === 0) { bad(qw, "at least one topic is required"); continue; }
    let topicsOk = true;
    for (const t of q.topics) {
      if (topicOwner.get(t) !== q.chapter) { bad(qw, `topic "${t}" does not belong to chapter "${q.chapter}"`); topicsOk = false; }
    }
    if (!topicsOk) continue;
    if (new Set(q.topics).size !== q.topics.length) { bad(qw, "duplicate topic"); continue; }

    // MCQ options
    let options;
    if (q.options != null) {
      if (!Array.isArray(q.options) || q.options.length < 2) { bad(qw, "options must list at least two choices"); continue; }
      options = [];
      let optsOk = true;
      for (const [j, o] of q.options.entries()) {
        if (!o || typeof o.id !== "string" || !o.id.trim() || typeof o.text !== "string" || !o.text.trim()) { bad(`${qw}.options[${j}]`, "id and text are required"); optsOk = false; continue; }
        if (options.some((x) => x.id === o.id)) { bad(`${qw}.options[${j}]`, `duplicate option id "${o.id}"`); optsOk = false; continue; }
        if (o.isCorrect != null && typeof o.isCorrect !== "boolean") { bad(`${qw}.options[${j}]`, "isCorrect must be true or false"); optsOk = false; continue; }
        options.push({ id: o.id.trim(), text: o.text.trim(), ...(o.isCorrect ? { isCorrect: true } : {}) });
      }
      if (!optsOk) continue;
      if (options.some((o) => o.isCorrect) && !q.answerSource) {
        bad(qw, "an answer may only be marked correct when answerSource names the marking scheme or solved paper it came from");
        continue;
      }
      if (options.filter((o) => o.isCorrect).length > 1) { bad(qw, "more than one option marked correct"); continue; }
    }
    if (q.type === "mcq" && !options) { bad(qw, "an MCQ needs its options"); continue; }
    if (q.type !== "mcq" && options) { bad(qw, "only an MCQ carries options"); continue; }

    // ---- appearances: the sole basis of every count the site shows ----
    if (!Array.isArray(q.appearances) || q.appearances.length === 0) {
      bad(qw, "at least one appearance record is required — a question with no recorded paper has no place in the bank");
      continue;
    }
    const appearances = [];
    let appOk = true;
    for (const [j, a] of q.appearances.entries()) {
      const aw = `${qw}.appearances[${j}]`;
      if (!a || typeof a !== "object") { bad(aw, "must be an object"); appOk = false; continue; }
      assertNoDerived(aw, a);
      if (a.paperKey != null) { bad(aw, "paperKey is derived from board + year; remove it"); appOk = false; continue; }

      const board = T.boardSlugFromName(String(a.board ?? ""));
      if (!board) { bad(aw, `unknown board "${a.board}"`); appOk = false; continue; }
      const year = Number(a.year);
      if (!Number.isInteger(year) || year < T.FIRST_YEAR || year > T.LAST_YEAR) { bad(aw, `year must be ${T.FIRST_YEAR}–${T.LAST_YEAR}, got "${a.year}"`); appOk = false; continue; }

      const paperKey = `${classId}/${subject}/${year}/${board}`;
      if (!keys.has(paperKey)) { bad(aw, `the archive holds no paper ${paperKey} — a question cannot be recorded in a paper that is not there`); appOk = false; continue; }
      if (appearances.some((x) => x.board === board && x.year === year)) { bad(aw, `${board} ${year} is recorded twice for this question`); appOk = false; continue; }
      if (a.verifiedAt != null && !isIsoDate(a.verifiedAt)) { bad(aw, `verifiedAt must be YYYY-MM-DD, got "${a.verifiedAt}"`); appOk = false; continue; }
      if (a.marks != null && !(Number.isInteger(a.marks) && a.marks > 0)) { bad(aw, `marks must be a positive integer, got "${a.marks}"`); appOk = false; continue; }
      if (a.questionNo != null && (typeof a.questionNo !== "string" || !a.questionNo.trim())) { bad(aw, "questionNo must be non-empty when present"); appOk = false; continue; }

      appearances.push({
        board,
        year,
        paperKey,
        ...(a.questionNo ? { questionNo: String(a.questionNo).trim() } : {}),
        ...(a.marks != null ? { marks: a.marks } : {}),
        ...(a.source ? { source: String(a.source).trim() } : {}),
        ...(a.verifiedAt ? { verifiedAt: a.verifiedAt } : {}),
        ...(a.note ? { note: String(a.note).trim() } : {}),
      });
    }
    if (!appOk) continue;

    if (status === "curated" && appearances.some((a) => !a.verifiedAt)) {
      bad(qw, 'bank status is "curated", so every appearance needs a verifiedAt date — otherwise set the bank to "sample"');
      continue;
    }

    let id = q.id;
    if (id != null) {
      if (!isSlug(id)) { bad(qw, `id must be kebab-case, got "${id}"`); continue; }
      if (seenIds.has(id)) { bad(qw, `duplicate id "${id}"`); continue; }
    } else {
      id = `q-${fingerprint(q.text)}`;
    }
    seenIds.add(id);

    questions.push({
      id,
      class: classId,
      subject,
      type: q.type,
      text: q.text.trim().replace(/\s+/g, " "),
      ...(q.textUrdu ? { textUrdu: q.textUrdu.trim() } : {}),
      ...(q.marks != null ? { marks: q.marks } : {}),
      chapter: q.chapter,
      topics: [...q.topics],
      ...(options ? { options } : {}),
      ...(q.answerSource ? { answerSource: String(q.answerSource).trim() } : {}),
      fingerprint: fingerprint(q.text),
      appearances,
      status,
    });
  }

  return {
    class: classId,
    subject,
    status,
    ...(raw.curator ? { curator: String(raw.curator).trim() } : {}),
    ...(raw.sourceNote ? { sourceNote: String(raw.sourceNote).trim() } : {}),
    ...(raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
    chapters,
    questions,
  };
}

/**
 * Collapse questions whose normalised text is identical: one question, every paper it was seen in.
 * Different wording, even by one word, stays separate — that is what --check surfaces for review.
 */
function mergeDuplicates(bank) {
  const byFingerprint = new Map();
  const merged = [];

  for (const q of bank.questions) {
    const prior = byFingerprint.get(q.fingerprint);
    if (!prior || normalizeQuestionText(prior.text) !== normalizeQuestionText(q.text)) {
      if (prior) warn(`${bank.class}/${bank.subject}`, `fingerprint collision between "${prior.id}" and "${q.id}" — kept separate`);
      else byFingerprint.set(q.fingerprint, q);
      merged.push(q);
      continue;
    }
    if (prior.chapter !== q.chapter) {
      bad(`${bank.class}/${bank.subject}`, `"${q.id}" repeats "${prior.id}" but is filed under a different chapter (${q.chapter} vs ${prior.chapter})`);
      continue;
    }
    for (const a of q.appearances) {
      if (prior.appearances.some((x) => x.board === a.board && x.year === a.year)) {
        warn(`${bank.class}/${bank.subject}`, `${a.board} ${a.year} recorded twice for the same question (${prior.id} / ${q.id}) — kept once`);
        continue;
      }
      prior.appearances.push(a);
    }
    for (const t of q.topics) if (!prior.topics.includes(t)) prior.topics.push(t);
    if (q.type !== prior.type) warn(`${bank.class}/${bank.subject}`, `"${q.id}" repeats "${prior.id}" with a different type (${q.type} vs ${prior.type}) — kept ${prior.type}`);
    console.log(`  merged ${q.id} into ${prior.id} (same question text)`);
  }

  bank.questions = merged;
  return bank;
}

/** Add the counted fields. Every one of them is a count of `appearances`, nothing else. */
function derive(bank) {
  for (const q of bank.questions) {
    q.appearances.sort((a, b) => b.year - a.year || a.board.localeCompare(b.board));
    q.appearanceCount = q.appearances.length;
    q.verifiedCount = q.appearances.filter((a) => a.verifiedAt).length;
    q.boards = [...new Set(q.appearances.map((a) => a.board))].sort();
    q.years = [...new Set(q.appearances.map((a) => a.year))].sort((a, b) => b - a);
    q.topics.sort();
  }
  bank.questions.sort(
    (a, b) => b.appearanceCount - a.appearanceCount || b.verifiedCount - a.verifiedCount || a.chapter.localeCompare(b.chapter) || a.text.localeCompare(b.text),
  );
  return bank;
}

/** Report questions that look like the same question worded differently, for a human to merge. */
function reportSimilar(bank) {
  const qs = bank.questions;
  const pairs = [];
  for (let i = 0; i < qs.length; i++) {
    for (let j = i + 1; j < qs.length; j++) {
      const s = similarity(qs[i].text, qs[j].text);
      if (s >= SIMILARITY_REVIEW_THRESHOLD) pairs.push({ a: qs[i], b: qs[j], s });
    }
  }
  if (!pairs.length) return;
  console.log(`\n  ${bank.class}/${bank.subject}: ${pairs.length} pair(s) worth reviewing (overlap ≥ ${SIMILARITY_REVIEW_THRESHOLD}):`);
  for (const { a, b, s } of pairs.sort((x, y) => y.s - x.s)) {
    console.log(`    ${(s * 100).toFixed(0)}%  ${a.id}  "${a.text.slice(0, 70)}"`);
    console.log(`           ${b.id}  "${b.text.slice(0, 70)}"`);
  }
  console.log("    → if a pair is the same question, give both the same wording so they merge; otherwise leave them.");
}

function main() {
  if (!fs.existsSync(SOURCES)) {
    console.log(`No ${path.relative(ROOT, SOURCES)} directory — writing an empty question bank.`);
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), count: 0, banks: [] }) + "\n");
    fs.writeFileSync(OUT_STATS, JSON.stringify({ generatedAt: new Date().toISOString(), questions: 0, appearances: 0, verifiedAppearances: 0, repeated: 0, repeatedVerified: 0, banks: {}, counts: {} }, null, 1) + "\n");
    return;
  }

  const keys = paperKeySet();
  const files = fs.readdirSync(SOURCES).filter((f) => f.endsWith(".json")).sort();
  const banks = [];

  for (const f of files) {
    const bank = readBank(path.join(SOURCES, f), keys);
    if (!bank) continue;
    if (banks.some((b) => b.class === bank.class && b.subject === bank.subject)) {
      bad(f, `a bank for ${bank.class}/${bank.subject} already exists in another file`);
      continue;
    }
    banks.push(derive(mergeDuplicates(bank)));
  }

  if (CHECK) for (const b of banks) reportSimilar(b);

  // Nothing is written while a row is rejected: a half-built bank on disk is worse than none,
  // because the counts in it would be missing the records that failed validation.
  if (errors) {
    console.error(`\n${errors} row(s) rejected — manifests left untouched. Fix the sources and run again.`);
    process.exitCode = 1;
    return;
  }

  banks.sort((a, b) => a.class - b.class || a.subject.localeCompare(b.subject));

  // ---- manifests ----
  const all = banks.flatMap((b) => b.questions);
  const total = {
    questions: all.length,
    appearances: all.reduce((n, q) => n + q.appearanceCount, 0),
    verifiedAppearances: all.reduce((n, q) => n + q.verifiedCount, 0),
    repeated: all.filter((q) => q.appearanceCount >= 2).length,
    repeatedVerified: all.filter((q) => q.verifiedCount >= 2).length,
  };

  // Client-safe summary: per class and per class/subject, plus each bank's provenance.
  const counts = {};
  const bankMeta = {};
  for (const b of banks) {
    const key = `${b.class}/${b.subject}`;
    const add = (k, q) => {
      const c = (counts[k] ??= { questions: 0, appearances: 0, verifiedAppearances: 0, repeated: 0, repeatedVerified: 0 });
      c.questions++;
      c.appearances += q.appearanceCount;
      c.verifiedAppearances += q.verifiedCount;
      if (q.appearanceCount >= 2) c.repeated++;
      if (q.verifiedCount >= 2) c.repeatedVerified++;
    };
    for (const q of b.questions) { add(`${b.class}`, q); add(key, q); }
    const years = b.questions.flatMap((q) => q.years);
    bankMeta[key] = {
      status: b.status,
      ...(b.curator ? { curator: b.curator } : {}),
      ...(b.sourceNote ? { sourceNote: b.sourceNote } : {}),
      ...(b.updatedAt ? { updatedAt: b.updatedAt } : {}),
      chapters: b.chapters.length,
      firstYear: years.length ? Math.min(...years) : null,
      lastYear: years.length ? Math.max(...years) : null,
    };
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), count: all.length, banks }) + "\n");
  fs.writeFileSync(
    OUT_STATS,
    JSON.stringify({ generatedAt: new Date().toISOString(), ...total, banks: bankMeta, counts }, null, 1) + "\n",
  );

  console.log(`\n✓ data/questions.json: ${all.length} questions in ${banks.length} bank(s)`);
  for (const b of banks) {
    const rep = b.questions.filter((q) => q.appearanceCount >= 2).length;
    const ver = b.questions.filter((q) => q.verifiedCount >= 2).length;
    console.log(`  ${b.class}/${b.subject} [${b.status}]: ${b.questions.length} questions, ${b.questions.reduce((n, q) => n + q.appearanceCount, 0)} appearance records, ${rep} recorded in 2+ papers (${ver} of them verified)`);
  }
  console.log(`✓ data/question-stats.json: ${total.appearances} appearance records, ${total.verifiedAppearances} verified`);
  if (total.repeated > total.repeatedVerified) {
    console.log(`  note: ${total.repeated - total.repeatedVerified} repeated question(s) are not verified yet — the site labels them as unchecked records, not as repeated questions.`);
  }

  if (warnings) console.warn(`${warnings} warning(s)`);
  if (warnings && STRICT) { console.error("--strict: warnings treated as errors"); process.exitCode = 1; }
}

main();
