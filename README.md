# PakTestPro (Level-Project)

Marketing site, Punjab-board past-paper archive and institute portal, built with Next.js 16, React 19, TypeScript and Tailwind 4.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # validates the paper sources, then builds
npm run lint
```

## Past papers

Papers are **data, not pages**. Three routes render everything:

| route | shows |
|---|---|
| `/past-papers` | classes 9th–12th |
| `/past-papers/[classId]` | subjects of that class, grouped (Science / Arts / Compulsory / F.Sc / I.Com …) |
| `/past-papers/[classId]/[subject]` | every year 2011–2025 × every board, with View / Download for available papers |

- Taxonomy (classes, subjects, boards, years): `lib/papers/taxonomy.ts`
- Manifest the site reads: `data/papers.json` (generated, do not edit by hand)
- Sources: `scripts/sources/*.csv` — one row per paper, see `scripts/sources/README.md`
- Pipeline: `scripts/fetch-papers.mjs`

```bash
npm run papers:scrape -- "<page url>"  > scripts/sources/<name>.csv   # list PDF links on a page as CSV rows
npm run papers:build                                                    # validate + write data/papers.json
npm run papers:fetch                                                    # also download remote PDFs into public/pdfs/<class>/<subject>/<year>/<board>.pdf
npm run papers:check                                                    # HEAD-check every remote link
```

Old URLs (`/PDF/biology`, `/past-papers9`, `/past/pastpaper10`, …) permanently redirect to the new routes (`next.config.ts`, `data/legacy-routes.json`).

## Institute portal (`/login`)

There is no backend yet. Everything the portal does is persisted in the browser through `lib/store.ts`, so the UI is fully functional and the store is the single place to swap in an API later.

- Trial login: `admin@paktestpro.com` / `admin123` (shown on the login page). Sub users created by the admin can log in with their own email and password.
- Dashboard → Generate Paper: syllabus → class → book → pick board papers → **Save paper**.
- Saved Papers: view / download each file, rename, delete.
- Sub Users (admin): add, edit, activate/deactivate, delete.
- Account Activities: audit log of everything above.
- Change Password, Settings (institute name, address, contact, login email).

## Layout

```
app/
  page.tsx                 home
  past-papers/             archive (3 routes)
  register/ demo/ contact/ public pages
  login/                   portal: layout.tsx guards every /login/dashboard/* route
components/
  papers/                  PaperBrowser (filters + cards), PaperBuilder (select + save), PageHeading
lib/
  papers/                  taxonomy + query helpers over data/papers.json
  store.ts                 localStorage persistence + useStore() hook
scripts/
  fetch-papers.mjs         CSV → manifest (+ optional download / link-check / scrape)
  sources/                 CSV inputs
public/pdfs/<class>/<subject>/<year>/<board>.pdf
```
