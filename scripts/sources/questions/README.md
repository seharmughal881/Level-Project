# Question bank sources

One JSON file per class + subject, named `<class>-<subject>.json` (for example `10-biology.json`).
`npm run questions:build` validates every file against `lib/papers/taxonomy.ts` **and**
`data/papers.json`, merges repeated questions, and writes `data/questions.json` +
`data/question-stats.json`. A bad row fails the build.

## The one rule

**A curator records where a question was seen. The script does the counting.**

Writing `appearanceCount`, `verifiedCount`, `frequency`, `fingerprint`, `boards`, `years`,
`repeated` or `importance` into a source file is a hard error. Those fields exist only in the
generated manifest, and every one of them is a count of the `appearances` array — so there is no
code path by which a frequency the site shows can be anything other than the records below it.

Two more rules follow from it:

- Every appearance must cite a paper the archive actually holds. `board` + `year` are resolved to
  a `paperKey` (`class/subject/year/board`) and looked up in `data/papers.json`; a question
  recorded in a paper that is not there is rejected.
- A bank is `"status": "curated"` only if **every** appearance in it carries a `verifiedAt` date,
  meaning a human opened that paper and read the question on it. Anything else is
  `"status": "sample"`, and the site labels its numbers as unchecked records — never as repeated
  or important questions.

## File shape

```jsonc
{
  "class": 10,
  "subject": "biology",            // slug, English name or Urdu name — resolved by the taxonomy
  "status": "sample",              // "sample" | "curated"
  "curator": "Name / team",
  "sourceNote": "What the records were read from, and what is still unchecked.",
  "updatedAt": "2026-12-17",

  "chapters": [
    {
      "slug": "gaseous-exchange",
      "number": 10,                // chapter number as printed in the Punjab textbook
      "name": "Gaseous Exchange",
      "topics": [
        { "slug": "stomata-and-transpiration", "name": "Stomata and transpiration" }
      ]
    }
  ],

  "questions": [
    {
      "id": "bio10-stomata-define",     // optional, kebab-case; derived from the text if omitted
      "type": "short",                  // "mcq" | "short" | "long"
      "text": "Define stomata and state their function in a leaf.",
      "textUrdu": "…",                  // optional, when the paper prints both media
      "marks": 2,
      "chapter": "gaseous-exchange",
      "topics": ["stomata-and-transpiration"],

      "appearances": [
        {
          "board": "lahore",            // any spelling the taxonomy recognises
          "year": 2019,
          "questionNo": "2(iii)",       // as printed on the paper
          "marks": 2,
          "source": "ilmkidunya",
          "verifiedAt": "2026-12-17",   // omit until someone has checked this record
          "note": "Group I"
        }
      ]
    }
  ]
}
```

MCQs additionally carry `options`: at least two `{ "id", "text" }`. An option may be marked
`"isCorrect": true` **only** when the question also carries `answerSource` naming the marking
scheme or solved paper the key came from, and only one option may be marked.

## Repeat detection

`lib/questions/normalize.mjs` reduces question text to a comparison form: NFKC, Urdu/Arabic letter
variants unified (ي→ی, ك→ک, ه→ہ …), harakat and tatweel dropped, Arabic-Indic digits to ASCII,
leading question labels (`Q.1`, `(iii)`, `3-`) stripped, punctuation to spaces, lowercased, and
`the` / `a` / `an` removed. Its FNV-1a hash is the question's `fingerprint`.

Two questions are merged into one — with their appearance records pooled — **only** when the
normalised text is identical. The matching is lexical, so the same question asked in different
words stays separate on purpose. `npm run questions:check` lists pairs whose word overlap is
≥ 70% so a curator can decide; the script never merges on similarity by itself.

## Workflow

```bash
npm run questions:build    # validate + write the manifests
npm run questions:check    # the above, plus near-duplicate pairs to review
npm run questions:strict   # fail on warnings too (use in CI)
```

Adding a subject is one new file; no code changes. The site picks it up from
`data/questions.json` on the next build.

## Verifying a record

1. Open the paper the record cites — `/past-papers/<class>/<subject>/<year>/<board>`, linked from
   every appearance row in the UI for exactly this purpose.
2. Find the question, confirm the wording and the printed question number.
3. Add `"verifiedAt": "<today>"` to that appearance.
4. When every record in the file carries one, change `"status"` to `"curated"`.
