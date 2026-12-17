#!/usr/bin/env node
// Builds the mock-exam question bank: validates every curated file in data/mcqs/ against the
// site taxonomy and compiles them into data/mcqs.json (server-side bank) and data/mcq-stats.json
// (small client-safe counters, like data/stats.json does for past papers).
//
// Curation format (data/mcqs/<class>-<subject>.json) is deliberately terser than the runtime
// format: options are a plain array and `answer` is their index. This script expands that into
// the shape lib/mocks/types.ts describes, so curators never hand-write ids or option letters.
//
// Usage: node scripts/build-mcqs.mjs [--check]
import fs from "node:fs";
import path from "node:path";
import { ROOT, loadTaxonomy } from "./lib/taxonomy.mjs";

const SRC_DIR = path.join(ROOT, "data", "mcqs");
const OUT_BANK = path.join(ROOT, "data", "mcqs.json");
const OUT_STATS = path.join(ROOT, "data", "mcq-stats.json");
const OUT_INDEX = path.join(ROOT, "data", "mcq-index.json");
const OPTION_IDS = ["a", "b", "c", "d", "e"];
const DIFFICULTIES = new Set(["easy", "medium", "hard"]);
const checkOnly = process.argv.includes("--check");

const taxonomy = loadTaxonomy();
const errors = [];
const fail = (file, msg) => errors.push(`${file}: ${msg}`);

/** data/mcqs/9-biology.json → one validated, expanded list of runtime questions. */
function readBank(file) {
  const rel = path.join("data", "mcqs", file);
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(path.join(SRC_DIR, file), "utf8"));
  } catch (e) {
    fail(rel, `invalid JSON – ${e.message}`);
    return [];
  }

  const classId = taxonomy.parseClassId(raw.class);
  if (!classId) return (fail(rel, `class "${raw.class}" is not 9, 10, 11 or 12`), []);
  const subject = (taxonomy.SUBJECTS[classId] ?? []).find((s) => s.slug === raw.subject);
  if (!subject) return (fail(rel, `subject "${raw.subject}" is not in the ${classId}th class taxonomy`), []);
  if (!raw.chapters || typeof raw.chapters !== "object") return (fail(rel, "missing the `chapters` map"), []);
  if (!Array.isArray(raw.questions) || raw.questions.length === 0) return (fail(rel, "has no questions"), []);

  const slug = `${classId}-${subject.slug}`;
  const expected = `${slug}.json`;
  if (file !== expected) fail(rel, `should be named ${expected} to match its class and subject`);

  const out = [];
  raw.questions.forEach((q, i) => {
    const at = `${rel} #${i + 1}`;
    const chapter = Number(q.ch);
    const chapterName = raw.chapters[String(chapter)];
    if (!chapterName) return fail(at, `chapter ${q.ch} is not listed in this file's \`chapters\` map`);
    if (typeof q.stem !== "string" || q.stem.trim().length < 10) return fail(at, "stem is missing or too short");
    if (!Array.isArray(q.options) || q.options.length < 3 || q.options.length > OPTION_IDS.length) return fail(at, "needs between 3 and 5 options");
    if (q.options.some((o) => typeof o !== "string" || !o.trim())) return fail(at, "has an empty option");
    if (new Set(q.options.map((o) => o.trim().toLowerCase())).size !== q.options.length) return fail(at, "has duplicate options");
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) return fail(at, `\`answer\` must be an option index 0–${q.options.length - 1}`);
    if (q.difficulty && !DIFFICULTIES.has(q.difficulty)) return fail(at, `difficulty "${q.difficulty}" is not easy, medium or hard`);
    if (q.marks != null && !(Number(q.marks) > 0)) return fail(at, "`marks` must be a positive number");
    if (q.paperKey && !/^(9|10|11|12)\/[a-z0-9-]+\/\d{4}\/[a-z-]+$/.test(q.paperKey)) return fail(at, `\`paperKey\` "${q.paperKey}" is not a class/subject/year/board key`);

    // Curated files list the correct answer first for readability; the stored order is rotated by
    // the question's position so the bank itself is not an answer key, and the runtime shuffles again.
    const rotate = i % q.options.length;
    const options = q.options.map((_, k) => q.options[(k + rotate) % q.options.length]);
    const answerIndex = (q.answer - rotate + q.options.length) % q.options.length;

    out.push({
      id: `${slug}-${String(i + 1).padStart(3, "0")}`,
      class: classId,
      subject: subject.slug,
      chapter,
      chapterName,
      topic: q.topic || undefined,
      difficulty: q.difficulty || "medium",
      marks: Number(q.marks) || 1,
      stem: q.stem.trim(),
      options: options.map((text, k) => ({ id: OPTION_IDS[k], text: text.trim() })),
      answer: OPTION_IDS[answerIndex],
      explanation: q.explanation ? String(q.explanation).trim() : undefined,
      origin: q.paperKey ? "past-paper" : "curated",
      paperKey: q.paperKey || undefined,
    });
  });
  return out;
}

const files = fs.existsSync(SRC_DIR) ? fs.readdirSync(SRC_DIR).filter((f) => f.endsWith(".json")).sort() : [];
if (files.length === 0) {
  console.error("No curated question files found in data/mcqs/.");
  process.exit(1);
}

const questions = files.flatMap(readBank);
const seen = new Set();
for (const q of questions) {
  if (seen.has(q.id)) errors.push(`duplicate question id ${q.id}`);
  seen.add(q.id);
}
// Two identical stems inside one subject would let a test ask the same thing twice.
const stems = new Map();
for (const q of questions) {
  const key = `${q.class}/${q.subject}/${q.stem.toLowerCase().replace(/\s+/g, " ")}`;
  if (stems.has(key)) errors.push(`${q.id} repeats the stem of ${stems.get(key)}`);
  else stems.set(key, q.id);
}

if (errors.length) {
  console.error(`Question bank has ${errors.length} problem(s):`);
  for (const e of errors) console.error(`  • ${e}`);
  process.exit(1);
}

// Counters the browser may read: "9/biology" → 30, plus the chapters each subject covers.
const counts = {};
const chapters = {};
for (const q of questions) {
  counts[`${q.class}`] = (counts[`${q.class}`] ?? 0) + 1;
  counts[`${q.class}/${q.subject}`] = (counts[`${q.class}/${q.subject}`] ?? 0) + 1;
  const list = (chapters[`${q.class}/${q.subject}`] ??= {});
  list[q.chapter] ??= { name: q.chapterName, count: 0 };
  list[q.chapter].count++;
}

const bank = { generatedAt: new Date().toISOString(), count: questions.length, questions };
// A compact id → [class, subject, chapter, marks] map (a few KB) so the browser can describe a
// stored attempt — history, subject and chapter breakdown — without downloading the whole bank.
const index = Object.fromEntries(questions.map((q) => [q.id, [q.class, q.subject, q.chapter, q.marks]]));
const stats = {
  generatedAt: bank.generatedAt,
  total: questions.length,
  subjects: Object.keys(counts).filter((k) => k.includes("/")).length,
  counts,
  chapters,
};

if (checkOnly) {
  console.log(`✓ ${questions.length} questions in ${files.length} files are valid (nothing written).`);
  process.exit(0);
}

fs.writeFileSync(OUT_BANK, JSON.stringify(bank));
fs.writeFileSync(OUT_STATS, JSON.stringify(stats, null, 2));
fs.writeFileSync(OUT_INDEX, JSON.stringify({ generatedAt: bank.generatedAt, questions: index }));
console.log(`✓ data/mcqs.json – ${questions.length} questions from ${files.length} subject files`);
for (const key of Object.keys(counts).filter((k) => k.includes("/")).sort()) {
  console.log(`    ${key.padEnd(20)} ${String(counts[key]).padStart(3)} MCQs · ${Object.keys(chapters[key]).length} chapters`);
}
