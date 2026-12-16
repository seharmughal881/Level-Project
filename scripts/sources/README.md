# Past-paper sources

Every `*.csv` in this folder is read by `npm run papers:build` and merged into `data/papers.json`.

Columns (header row required, order does not matter):

| column  | example                                   | notes                                                        |
|---------|-------------------------------------------|--------------------------------------------------------------|
| class   | `9`, `10`, `11`, `12` (or `9th`)          |                                                              |
| subject | `biology` or `Biology` or `اردو لازمی`     | slug or display name from `lib/papers/taxonomy.ts`           |
| year    | `2011` … `2025`                           |                                                              |
| board   | `Lahore Board`, `BISE Multan`, `dg-khan`  | fuzzy-matched to one of the 9 Punjab boards                  |
| url     | `https://…/paper.pdf` or `/pdfs/9/…pdf`   | remote link, or a file already inside `public/`              |
| title   | optional                                  | free text shown under the card                               |

Workflow for adding papers from another website:

```bash
# 1. list every PDF link on a page – prints CSV rows with year/board guessed from link text
npm run papers:scrape -- "https://example.com/9th-class-biology-past-papers"  > scripts/sources/9-biology.csv
#    then fill in the class/subject columns in that file

# 2. validate the rows and write data/papers.json (remote links stay remote)
npm run papers:build

# 3. optional – download every remote PDF into public/pdfs/<class>/<subject>/<year>/<board>.pdf
npm run papers:fetch

# 4. optional – check that every remote link still responds
npm run papers:check
```

`npm run build` runs `papers:build` automatically, so a bad row fails the build instead of shipping a broken link.
