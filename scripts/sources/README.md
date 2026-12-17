# Past-paper sources

`npm run papers:build` (also run automatically before `npm run build`) reads everything in this
folder, validates it against `lib/papers/taxonomy.ts` and writes:

- `data/papers.json` – every unsolved paper (PDF link or scanned pages)
- `data/solved.json` – solved compilations
- `data/stats.json` – small counters used by client components

A bad row fails the build instead of shipping a broken link.

## Files

| file | produced by | what it holds |
|------|-------------|---------------|
| `ustad360.csv` | `npm run papers:scrape:ustad360` | direct PDF links, 2018 onward, every Punjab board, classes 9–12 |
| `ilmkidunya.json` | `npm run papers:scrape:ilmkidunya` | scanned pages (one JPG per objective/subjective part) for years with no PDF, 2004 onward |
| `existing.csv` | hand written | the PDFs that live in `public/pdfs/` |
| `solved.csv` | hand curated from `solved-candidates.csv` / `pakcity-candidates.csv` | solved compilations (zahidenotes.com, pakcity.org) |
| `*-candidates.csv` | `npm run papers:scrape:solved` | raw candidates for review; not read by the build |

Any other `*.csv` you add is read too. Columns for unsolved PDFs:

| column  | example                                   | notes |
|---------|-------------------------------------------|-------|
| class   | `9`, `10`, `11`, `12` (or `9th`)          | |
| subject | `biology` or `Biology` or `اردو لازمی`     | slug or display name from the taxonomy |
| year    | `2005` … `2026`                           | |
| board   | `Lahore Board`, `BISE Multan`, `dg-khan`  | fuzzy-matched to one of the 9 Punjab boards |
| url     | `https://…/paper.pdf` or `/pdfs/9/…pdf`   | remote link, or a file already inside `public/` |
| title   | optional, e.g. `Group I`                  | label shown when a paper has several files |
| source  | optional, e.g. `ustad360`                 | shown as "source: …" on the card |

Several rows may share class/subject/year/board (Group I and Group II files); they are kept as
`files[]` on one paper. Scanned pages are only used where no PDF exists for that paper.

Columns for `solved.csv`: `class,subject,board,years,title,url,source[,page]` – `board` is a board
or `all`; `years` is empty, `2019` or `2019-2024` (only what the source itself states).

## Workflow

```bash
npm run papers:scrape:ustad360        # refresh PDF links (fast, ~90 pages)
npm run papers:scrape:ilmkidunya      # refresh scans (slow: thousands of pages; cached with SCRAPE_CACHE=<dir>)
npm run papers:scrape:solved          # list solved candidates → review → edit solved.csv
npm run papers:build                  # validate + write data/*.json
npm run papers:check                  # HEAD-check every remote link
npm run papers:fetch                  # optional: mirror every remote PDF into public/pdfs (≈ GBs)
```

Set `SCRAPE_CACHE=/some/dir` to cache fetched HTML between runs.

Scanned papers are served through `/api/paper-pdf/<class>/<subject>/<year>/<board>`, which fetches the
page images from the source and binds them into one PDF on the fly (no dependency, see `lib/papers/pdf.ts`).
