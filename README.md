# PakTestPro (Level-Project)

Marketing site, Punjab-board past-paper archive and institute portal, built with Next.js 16, React 19, TypeScript and Tailwind 4.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # validates the paper and question sources, then builds
npm run lint
```

Set `NEXT_PUBLIC_SITE_URL` (for example `https://www.example.com`) in the build environment so the sitemap, robots file and Open Graph tags carry the right origin. Without it they default to `https://paktestpro.com`.

## Past papers

Papers are **data, not pages**. Five routes and one API render everything:

| route | shows |
|---|---|
| `/past-papers` | classes 9th–12th with counts |
| `/past-papers/[classId]` | subjects of that class, grouped (Science / Arts / Compulsory / F.Sc / I.Com …), paper + solved counts |
| `/past-papers/[classId]/[subject]` | solved compilations for the subject, then every year × every board with View / Download / Solved |
| `/past-papers/[classId]/[subject]/[year]/[board]` | one paper: embedded PDF, or the scanned pages with a tabbed viewer; links to other boards / years |
| `/search` | client-side search over every paper (`lib/papers/search.ts`, index in `data/search-index.json`, ~22 KB gzipped, loaded on demand) |
| `/api/paper-pdf/[classId]/[subject]/[year]/[board]` | always a PDF: redirects to the file, or binds the scan images into a PDF on the fly (`lib/papers/pdf.ts`) |

Two kinds of paper exist in the manifest:

- **PDF** – `url` (and `files[]` when Group I / Group II are separate files). Linked from the source site; `npm run papers:fetch` mirrors them into `public/pdfs/`.
- **Scanned** – `pages[]` of JPG images (objective / subjective per group, Urdu / English medium) for the years no PDF exists. Shown in `PaperScanViewer`; downloadable through the API route.

**Solved papers** are compilations (one PDF per class + subject, sometimes per board) published by third-party teachers; `data/solved.json` lists them and every card whose class/subject/board/year falls inside a compilation shows a **Solved** button.

- Taxonomy (classes, subjects, boards, years): `lib/papers/taxonomy.ts`
- Client-safe types/helpers: `lib/papers/model.ts`; counters: `lib/papers/stats.ts`; server data access: `lib/papers/index.ts`
- Manifests the site reads: `data/papers.json`, `data/solved.json`, `data/stats.json`, `data/search-index.json` (generated, do not edit by hand)
- SEO/PWA plumbing: `app/sitemap.ts` (every class, subject and paper URL), `app/robots.ts`, `app/manifest.ts`, `app/not-found.tsx`; site constants in `lib/site.ts`
- Sources and scrapers: `scripts/sources/`, `scripts/scrape/` — see `scripts/sources/README.md`
- Pipeline: `scripts/fetch-papers.mjs` (runs automatically before `next build`)

```bash
npm run papers:scrape:ustad360     # PDF links 2018 onward (ustad360.com)
npm run papers:scrape:ilmkidunya   # scanned pages for the remaining years (ilmkidunya.com) – slow, cache with SCRAPE_CACHE=<dir>
npm run papers:scrape:solved       # solved-paper candidates → review → scripts/sources/solved.csv
npm run papers:build               # validate + write data/*.json
npm run papers:check               # HEAD-check every remote link
npm run papers:fetch               # optional: mirror remote PDFs into public/pdfs/<class>/<subject>/<year>/<board>.pdf
```

Sources are credited on every card ("source: …"). Where a source site says in `robots.txt` that it does not want automated clients (e.g. pastpapers.info) it is not used.

Old URLs (`/PDF/biology`, `/past-papers9`, `/past/pastpaper10`, …) permanently redirect to the new routes (`next.config.ts`, `data/legacy-routes.json`).

## Repeated questions & important topics

A question bank on top of the archive: `/repeated-questions` shows questions recorded in more than
one Punjab Board paper, where each one appeared, and how often each topic comes up.

Papers are stored paper-level (PDF / scan links), so question-level data is a separate, curated
layer — one JSON file per class + subject in `scripts/sources/questions/`, validated into
`data/questions.json` and `data/question-stats.json` by `scripts/build-questions.mjs`.

```bash
npm run questions:build    # validate + write data/questions.json + data/question-stats.json
npm run questions:check    # the above, plus near-duplicate pairs to review by hand
npm run questions:strict   # fail on warnings too (CI)
```

### The integrity contract

Students are shown these counts, so nothing about frequency is authorable:

- **Frequency is counted, never written.** A curator records *appearances* — one entry per paper
  the question was read in, with its board, year and printed question number. The script derives
  `appearanceCount`, `verifiedCount`, `boards` and `years` from that array. A source file that
  contains any of those fields is rejected outright.
- **Every appearance must cite a real paper.** `board` + `year` resolve to a `paperKey` that is
  looked up in `data/papers.json`; a record pointing at a paper the archive does not hold fails the
  build. The UI links every record to that paper, so any count can be checked by the reader.
- **Two evidence tiers, and the wording follows them** (`evidenceTier` in `lib/questions/model.ts`).
  A record counts as *verified* only once a person has opened the cited paper and confirmed the
  wording; a bank may only call itself `"curated"` when every record in it is verified. Until then
  the bank is `"sample"` and the page states that its numbers describe the dataset, not the boards.
  Nothing is called *repeated* or *important* on weaker evidence than that.
- **It is analysis, not prediction.** Every page says so; there is no scoring, weighting or forecast
  anywhere in the pipeline, and no paid or external AI service is involved.

### Repeat detection

`lib/questions/normalize.mjs` (plain JS, shared by the app and the Node script so the two can never
drift) reduces question text to a comparison form: NFKC, Urdu/Arabic letter variants unified
(ي→ی, ك→ک, ه→ہ), harakat and tatweel dropped, Arabic-Indic digits to ASCII, leading question labels
(`Q.1`, `(iii)`, `3-`) stripped, punctuation to spaces, lowercased, `the`/`a`/`an` removed. Its
FNV-1a hash is the question's `fingerprint`.

Questions merge — pooling their appearance records — **only** when that normalised text is
identical. Matching is lexical, so the same question in different words stays separate on purpose;
`questions:check` reports pairs with ≥ 70% word overlap (Sørensen–Dice) for a curator to decide on,
and the script never merges on similarity itself.

### What ships today

Two seed banks, both `sample`: **10th Biology** (16 questions) and **9th Physics** (13 questions),
88 appearance records across 2015–2026 and nine boards. None of those records has been checked
against the original paper yet, so the site currently labels every count as unverified — which is
the honest state, and what the amber notice on the page says. Verifying a record is step-by-step in
`scripts/sources/questions/README.md`.

Students can bookmark any question (stored per device through the same student repository as paper
bookmarks); saved questions appear under **Student zone → My papers → Saved questions**.

| route | shows |
|---|---|
| `/repeated-questions` | the bank, filtered by `?class=`, `?subject=`, `?board=`, `?chapter=`, `?type=`, `?repeated=1`, `?q=`, `?saved=1` |

- Curated sources: `scripts/sources/questions/` (see its README for the authoring contract)
- Client-safe types/helpers: `lib/questions/model.ts`; counters: `lib/questions/stats.ts`; server data access: `lib/questions/index.ts`; normalisation: `lib/questions/normalize.mjs`
- Manifests the site reads: `data/questions.json`, `data/question-stats.json` (generated, do not edit by hand)

## Mock examinations (`/mock-tests`)

Timed, board-pattern MCQ papers a student actually sits in the browser, with an instant result.
Nothing here is extracted from the scanned past papers: the bank is **hand-written and checked
against the Punjab board syllabus**, and the archive stays what it is — papers to read and download.

Flow: **class → subject → board → examination type → timed paper → result**, with a question
palette, mark-for-review, free navigation, a submit confirmation and automatic submission when
time ends.

| route | shows |
|---|---|
| `/mock-tests` | class picker, what the bank holds, how it is built |
| `/mock-tests/[classId]` | subjects that have questions, with counts; the full-length paper teaser |
| `/mock-tests/[classId]/[subject]` | setup (board, type, chapter) → the exam → the result |
| `/mock-tests/history` | every attempt on this device, with per-subject performance |

**Examination types** (`EXAM_TYPES` in `lib/mocks/types.ts`): board pattern (12 MCQs / 15 min at
matric, 17 / 20 at intermediate), quick test (10 / 10 min), chapter-wise (5 / 6 min), half book —
first and second — (15 / 18 min), full book (25 / 30 min), and full-length multi-subject papers.
One mark per MCQ, no negative marking, Punjab grading bands (A+ ≥ 80 … E ≥ 33).

**Results** report total and obtained marks, percentage, grade, correct / incorrect / unattempted,
time consumed against time allowed, subject performance, a chapter-wise breakdown, the weakest
chapters to revise next, and a question-by-question review with the correct answer and a short
explanation.

### The question bank

`data/mcqs/<class>-<subject>.json` is the curation format (options as a plain array, `answer` as
their index); `npm run mcqs:build` validates it — taxonomy, chapters, option count, duplicate
stems, answer index — and compiles `data/mcqs.json` plus the client-safe `data/mcq-stats.json` and
`data/mcq-index.json`. `npm run mcqs:check` validates without writing, and `prebuild` runs the
build. Authoring rules: `data/mcqs/README.md`. Question ids are stored in every attempt, so
append to a file, never reorder it.

Ships today: **355 MCQs** across 12 subject banks — Biology, Chemistry and Physics for 9th, 10th,
11th and 12th, 28–30 each. Every chapter of every book has at least one MCQ, so whole-book and
half-book tests sample the entire syllabus, but depth per chapter is still 1–5: only 78 of the 127
chapters (61%) hold the three a chapter-wise test needs. Matric is deepest (every 9th chapter
qualifies); intermediate is thinnest (12th Chemistry spreads 30 MCQs over 16 chapters, so only one
chapter qualifies). Thin chapters are disabled in the chapter dropdown rather than silently served. The exam engine also draws the
*gradable* MCQs out of the provenance-tracked bank above (`fromPaperBank()` in
`lib/mocks/index.ts`): an MCQ recorded off a real paper joins the pool as soon as it carries a
cited answer key, so curating that bank feeds mock tests automatically. None does yet.

### How it is built

- Client-safe: `lib/mocks/types.ts` (question, test and exam-type model), `blueprint.ts` (seeded,
  chapter-spread paper assembly), `scoring.ts` (grading, breakdowns, grades), `session.ts` (the
  running exam, kept in `localStorage` with an absolute end time), `stats.ts`, `question-index.ts`.
- Server data access: `lib/mocks/index.ts` — only the chosen subject's questions reach the browser.
- UI: `components/mock/` — `MockExam.tsx` (owns the attempt), `ExamSetup`, `ExamRunner`, `Palette`,
  `ExamResult`, `HistoryPanel`.
- A test is `{ sections: [{ subject, questions }] }`, so a single-subject paper and a full-length
  multi-subject paper are the same structure; the result screen reports per section.
- History is stored through the existing student repository (`lib/data`): one `Attempt`
  (`kind: "quiz"`, `quizId` = `class/subject/board/examType`) plus one `AttemptAnswer` per
  question, blanks included — so attempts are part of the Student zone's JSON backup.

## Institute portal (`/login`)

There is no backend yet. Everything the portal does is persisted in the browser through `lib/store.ts`, so the UI is fully functional and the store is the single place to swap in an API later.

- Trial login: `admin@paktestpro.com` / `admin123` (shown on the login page). Sub users created by the admin can log in with their own email and password.
- Dashboard → Generate Paper: syllabus → class → book → pick board papers → **Save paper**.
- Saved Papers: view / download each file, rename, delete.
- Sub Users (admin): add, edit, activate/deactivate, delete.
- Account Activities: audit log of everything above.
- Change Password, Settings (institute name, address, contact, login email).

## Student zone (`/student`)

A dashboard for matric and intermediate students, built on the archive. No account is needed yet: the profile and all activity live in this browser.

- `/student` – onboarding (name, class, board, subjects, exam date, daily target) the first time; afterwards the dashboard: exam countdown, papers viewed / completed / saved, day streak, overall preparation ring, subject-wise progress bars, today's target, "Continue learning" (papers opened but not completed, plus the newest unseen paper per subject), recently viewed and saved papers.
- `/student/library` – saved, recently viewed and completed papers with remove actions.
- `/student/planner` – the study planner: pick subjects and the date of the first paper, add chapters and topics, and it schedules them across the days before the exam. Tabs are Today (today's tasks, carried-over work, logged minutes), Calendar (month view), Syllabus (chapters and topics, past papers can be added as topics), Revision (spaced repetition after each completed topic, plus a final chapter sweep in the reserved days before the exam), Progress (daily and weekly minutes, streak, consistency, subject-wise completion) and Plan (daily target, off days, revision buffer and spacing).
- `/student/settings` – edit the profile, download / restore a JSON backup, delete all data.
- Every paper page records a view and offers **Save paper** and **Mark as completed** (`components/student/PaperActions.tsx`).

All numbers come from recorded activity. "Preparation scope" = papers of the student's class, chosen subjects and board (or every board when none is chosen); progress is completed papers in that scope.

### Student data layer (`lib/data/`)

`StudentRepo` (`repo.ts`) is the only contract UI code may use. `LocalRepo` (`local-repo.ts`) implements it over `Tables` (`storage.ts`), a table-shaped storage service with two backends: **localStorage** (default) and **IndexedDB** (`idb.ts`; opt in with `localStorage.setItem("ptp.student.backend", "idb")` before first use). Records (`types.ts`) carry UUID ids and ISO timestamps and reference papers by their `class/subject/year/board` key, so they map one-to-one onto database tables; `exportAll` / `importAll` move a device's data. The planner adds three stores — `chapters`, `topics` and `sessions` (the study log) — and extra optional fields on `StudyPlan` and `StudyTask`; removing a plan, chapter or topic cascades to everything below it, and the backup is now version 4 (version 2 and 3 backups still import, with the planner empty). Dashboard numbers are pure functions in `metrics.ts`, and the planner's own rules are pure functions in `lib/planner/`. `getRepo()` and the `useRepoQuery` hook (loading / error / data) live in `index.ts`.

## Student engagement (`lib/engagement/`)

Brings students back without inventing anything. Every figure, badge and reminder is derived from
records the student actually created on their own device; there are **no leaderboards, no ranks and
no other students anywhere in the feature**, and nothing is seeded, estimated or back-filled.

| Route | Shows |
|---|---|
| `/student` | dashboard, plus the question of the day, this week's goal, the streak and anything due for revision |
| `/student/challenge` | the Daily Question Challenge |
| `/student/progress` | `?tab=subjects` subject completion · `?tab=goals` weekly goal, streak and milestones · `?tab=revision` revision schedule |
| `/student/achievements` | badges and the completed-paper milestone track |
| `/student/stats` | personal learning statistics |
| `/api/daily-challenge` | the day's questions for one class and subject list (the question bank is server-side only) |

**Daily Question Challenge.** Questions come from the past-paper question bank (`lib/questions`), so
they are real board questions with a record of how often each has appeared. Most of that bank is
short/long answer and carries **no answer key**, because the bank will not invent one — so those
questions are attempted and then *self-marked* ("I could answer this" / "needs revision"), and that
rating is stored and reported as a self-rating, never as a score. Only an MCQ whose correct option
the bank can cite from a marking scheme is auto-marked. The set is deterministic: the pool is
ordered once per class and subject list, then walked forward one window per day, so reloading does
not reshuffle it and a student sees new questions each day until the pool is used up. Where the bank
does not reach a student's subjects yet, the challenge says so instead of filling the gap.

**Streaks, goals and reminders.** A day counts when a paper was opened, completed or revised, or the
daily challenge was finished. Weeks run Monday–Sunday; the week in progress is deliberately excluded
from "weeks met" so the figure cannot go down again on Monday. Revision follows an expanding
schedule (3, 10, 30, 90 days) that re-bases on any genuine contact with the paper, and the round
only advances when the student says they revised it, so the schedule cannot claim revision that did
not happen. Every reminder can be snoozed, and the whole feature can be switched off in settings.

**Badges.** Every badge in `badges.ts` is `value >= target` over the engagement summary, which is why
a locked badge can show its real progress and why none can be awarded without a number behind it.
Awards are written once and kept (`Award` in `lib/data`), so deleting a paper from the history does
not silently take a badge back. The only thing that ever appears unasked is one dismissible line on
the dashboard; there is no pop-up, no sound and no animation on arrival, and movement is suppressed
under `prefers-reduced-motion`.

- Pure logic (unit-testable, no storage, no React): `activity.ts` (days, streaks, calendar),
  `goals.ts` (weeks), `revision.ts` (spaced schedule), `badges.ts` (catalogue), `challenge.ts`
  (selection + reading attempts), `summary.ts` (one pass that every panel reads from)
- Client entry point: `lib/engagement/index.ts` — `useEngagement(profile)`
- Server-only bridge to the question bank: `lib/engagement/question-source.ts`
- UI: `components/student/engagement/`
- Storage: two new stores, `awards` and `revisions` (`lib/data`), and `weeklyTarget` /
  `revisionReminders` on the profile. The backup format is now version 3; version 2 backups still
  restore, with those stores empty.

## Layout

```
app/
  page.tsx                 home
  past-papers/             archive (4 routes)
  repeated-questions/      question bank: repeated questions + topic frequency
  mock-tests/              timed mock examinations (3 routes) + history
  search/                  search page
  student/                 student zone: dashboard, library, planner, settings
  sitemap.ts robots.ts manifest.ts not-found.tsx
  api/paper-pdf/           PDF endpoint (redirect or scans → PDF)
  register/ demo/ contact/ public pages
  login/                   portal: layout.tsx guards every /login/dashboard/* route
components/
  papers/                  PaperBrowser (filters + cards), PaperScanViewer, SolvedList, PaperBuilder (select + save), PageHeading
  student/engagement/      daily challenge, streak, weekly goal, achievements, revision reminders, statistics
  student/                 StudentShell, Dashboard, Library, SettingsPanel, ProfileForm, PaperActions, ui
  planner/                 Planner shell + Setup, Today, Calendar, Syllabus, Revision, Progress, Settings views, actions
  questions/               QuestionFilters, QuestionList, TopicFrequencyTable, EvidenceNotice
  search/                  SearchBox
lib/
  papers/                  taxonomy, model (client-safe), stats, search (client-safe), index (server data), pdf (JPEG → PDF)
  questions/               question-bank taxonomy-aware model, stats, server data access, normalize.mjs (shared with scripts)
  data/                    student repository contract, storage service (localStorage / IndexedDB), metrics
  planner/                 study-planner rules: dates, schedule, progress, syllabus parsing (framework-free, unit-tested)
  site.ts                  site name / origin / theme
  store.ts                 localStorage persistence + useStore() hook
scripts/
  fetch-papers.mjs         sources → data/*.json (+ optional download / link-check / scrape)
  build-questions.mjs      scripts/sources/questions/*.json → data/questions.json + data/question-stats.json
  scrape/                  ustad360.mjs, ilmkidunya.mjs, solved.mjs, pakcity.mjs, lib.mjs
  lib/taxonomy.mjs         loads lib/papers/taxonomy.ts for the Node scripts
  test-planner.mjs         unit tests for lib/planner  (npm run test:planner)
  test-planner-store.mjs   planner storage + write-action tests (same script)
  sources/                 CSV / JSON inputs
public/pdfs/<class>/<subject>/<year>/<board>.pdf
```
