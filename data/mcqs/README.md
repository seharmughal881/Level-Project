# Curated MCQ bank (mock examinations)

One file per class and subject, named `<class>-<subject>.json`, where `<subject>` is the slug
used in `lib/papers/taxonomy.ts`. `npm run mcqs:build` validates every file and compiles them
into `data/mcqs.json` (the bank the server reads), `data/mcq-stats.json` and `data/mcq-index.json`
(small client-safe summaries). `npm run mcqs:check` validates without writing, and the build runs
automatically in `prebuild`.

## Format

```jsonc
{
  "class": 9,
  "subject": "biology",
  "chapters": { "1": "Introduction to Biology", "2": "Solving a Biological Problem" },
  "questions": [
    {
      "ch": 1,                       // must exist in `chapters`
      "topic": "Branches of biology",// optional, shown nowhere yet but used for future filters
      "difficulty": "easy",          // easy | medium | hard (default medium)
      "marks": 1,                    // optional, default 1
      "stem": "The branch of biology that deals with fossils is called:",
      "options": ["Palaeontology", "Parasitology", "Histology", "Embryology"],
      "answer": 0,                   // index into `options`
      "explanation": "Palaeontology is the study of fossils.",
      "paperKey": "9/biology/2019/lahore" // optional: the archive paper it was read from
    }
  ]
}
```

Write the correct option first — it reads better while curating. The build rotates the options
by each question's position before storing them, so `data/mcqs.json` is not an answer key in
option order, and the exam shuffles them again for every attempt.

## Rules the build enforces

- The class and subject must exist in the taxonomy, and the file name must match them.
- 3–5 options, none empty, no duplicates within a question; `answer` must index one of them.
- A stem of at least 10 characters, unique within the subject (no question asked twice).
- `ch` must appear in the file's `chapters` map; `marks` must be positive.
- `paperKey` must look like `class/subject/year/board`.

A question id is generated from the file and position (`9-biology-007`) and **ids are stored in
every attempt**, so never reorder or delete questions in the middle of a file — append instead,
otherwise old attempts will point at different questions.

## Depth, honestly

Aim for **at least three MCQs per chapter**: that is the minimum a chapter-wise test needs, and
`ExamSetup` disables any chapter below it. As of today 78 of 127 chapters clear that bar — the
intermediate banks, which spread ~30 questions over 11–16 chapters, are where new questions help
most. Appending to an existing file is always safe; reordering it is not (see above).

## What belongs here

Hand-written, syllabus-checked MCQs. Nothing in this directory is extracted automatically from
the scanned past papers. Questions that *were* read off a real paper, with the paper cited, live
in the separate provenance-tracked bank under `scripts/sources/questions/` (`lib/questions`);
the exam engine also draws the gradable MCQs from there — see `fromPaperBank()` in
`lib/mocks/index.ts` — once they carry a cited answer key.
