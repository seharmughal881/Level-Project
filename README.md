# PakTestPro (Level-Project)

Marketing site, Punjab-board past-paper archive and institute portal, built with Next.js 16, React 19, TypeScript and Tailwind 4.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # validates the paper sources, then builds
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
- `/student/settings` – edit the profile, download / restore a JSON backup, delete all data.
- Every paper page records a view and offers **Save paper** and **Mark as completed** (`components/student/PaperActions.tsx`).

All numbers come from recorded activity. "Preparation scope" = papers of the student's class, chosen subjects and board (or every board when none is chosen); progress is completed papers in that scope.

### Student data layer (`lib/data/`)

`StudentRepo` (`repo.ts`) is the only contract UI code may use. `LocalRepo` (`local-repo.ts`) implements it over `Tables` (`storage.ts`), a table-shaped storage service with two backends: **localStorage** (default) and **IndexedDB** (`idb.ts`; opt in with `localStorage.setItem("ptp.student.backend", "idb")` before first use). Records (`types.ts`) carry UUID ids and ISO timestamps and reference papers by their `class/subject/year/board` key, so they map one-to-one onto database tables; `exportAll` / `importAll` move a device's data. Dashboard numbers are pure functions in `metrics.ts`. `getRepo()` and the `useRepoQuery` hook (loading / error / data) live in `index.ts`.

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
  search/                  search page
  student/                 student zone: dashboard, library, settings
  sitemap.ts robots.ts manifest.ts not-found.tsx
  api/paper-pdf/           PDF endpoint (redirect or scans → PDF)
  register/ demo/ contact/ public pages
  login/                   portal: layout.tsx guards every /login/dashboard/* route
components/
  papers/                  PaperBrowser (filters + cards), PaperScanViewer, SolvedList, PaperBuilder (select + save), PageHeading
  student/engagement/      daily challenge, streak, weekly goal, achievements, revision reminders, statistics
  student/                 StudentShell, Dashboard, Library, SettingsPanel, ProfileForm, PaperActions, ui
  search/                  SearchBox
lib/
  papers/                  taxonomy, model (client-safe), stats, search (client-safe), index (server data), pdf (JPEG → PDF)
  data/                    student repository contract, storage service (localStorage / IndexedDB), metrics
  site.ts                  site name / origin / theme
  store.ts                 localStorage persistence + useStore() hook
scripts/
  fetch-papers.mjs         sources → data/*.json (+ optional download / link-check / scrape)
  scrape/                  ustad360.mjs, ilmkidunya.mjs, solved.mjs, pakcity.mjs, lib.mjs
  lib/taxonomy.mjs         loads lib/papers/taxonomy.ts for the Node scripts
  sources/                 CSV / JSON inputs
public/pdfs/<class>/<subject>/<year>/<board>.pdf
```
