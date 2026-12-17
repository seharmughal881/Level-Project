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

## Student data layer (`lib/data/`)

Foundation for the student side of the platform. `StudentRepo` (`repo.ts`) is the only contract UI code may use; `LocalRepo` (`local-repo.ts`) implements it on IndexedDB through the small wrapper in `idb.ts`, with export/import so a device's data can be uploaded when a backend exists. Records (`types.ts`) carry UUID ids and ISO timestamps and reference papers by their `class/subject/year/board` key, so they map one-to-one onto database tables. `getRepo()` and the `useRepoQuery` hook live in `index.ts`.

## Layout

```
app/
  page.tsx                 home
  past-papers/             archive (4 routes)
  search/                  search page
  sitemap.ts robots.ts manifest.ts not-found.tsx
  api/paper-pdf/           PDF endpoint (redirect or scans → PDF)
  register/ demo/ contact/ public pages
  login/                   portal: layout.tsx guards every /login/dashboard/* route
components/
  papers/                  PaperBrowser (filters + cards), PaperScanViewer, SolvedList, PaperBuilder (select + save), PageHeading
lib/
  papers/                  taxonomy, model (client-safe), stats, search (client-safe), index (server data), pdf (JPEG → PDF)
  data/                    student repository contract + IndexedDB implementation
  site.ts                  site name / origin / theme
  store.ts                 localStorage persistence + useStore() hook
scripts/
  fetch-papers.mjs         sources → data/*.json (+ optional download / link-check / scrape)
  scrape/                  ustad360.mjs, ilmkidunya.mjs, solved.mjs, pakcity.mjs, lib.mjs
  lib/taxonomy.mjs         loads lib/papers/taxonomy.ts for the Node scripts
  sources/                 CSV / JSON inputs
public/pdfs/<class>/<subject>/<year>/<board>.pdf
```
