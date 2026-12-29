# saude.open-data.pt

`health.open-data.pt` is the same site in English. Both addresses are in `apps/saude/wrangler.jsonc`.

How a public hospital works, told ten people at a time. `apps/saude/` is one page of static files, like `apps/dinheiro/`: a few
lines of Worker to pick the language, no database, and no source other than open-data.pt's public API.

## What it looks like, and why

One poster per question, each in its own colour, with ten figures: those that count are in full colour and the others are only a
shape. The first version showed everything at once and was too confusing, so a poster says one thing, in the size of a headline.

- The first posters are about the chosen hospital and its area. The last three are about the whole country, and the button at the
  top says so while they are on the screen.
- A hospital without a figure has no poster for it: Cascais and the cancer institutes have no health centres.
- A hospital with more patients than beds gets more than ten patients, on camp beds.
- `src/figures.ts` draws the figures. Every colour is a variable, so a figure fades by changing them.

## Two languages

Each address speaks one language, as at [dinheiro.open-data.pt](dinheiro.md#two-languages): `src/worker.ts` answers `saude.` with
`index.html` and `health.` with `en.html`. The hospital is in the address after `#`, so changing the language keeps it. What the
page says is in `src/words.ts`, where a text missing in English does not compile.

## How it gets its data

`bake.ts` reads the API before the build and writes `public/data.json`, which is not checked in. The page reads nothing else, so
**a new month shows only after the next build**. The bake fails, and the site stays as it was, when a list is missing or
does not add up.

`pnpm build:saude` bakes and builds. To try it: `pnpm --filter @open-data-pt/saude bake`, then
`pnpm --filter @open-data-pt/saude dev`, with English at `http://health.localhost:5173`. `OPEN_DATA_API` names another kernel.

## What the figures mean

- The SNS counts of emergencies, births and first appointments are **running totals since January**, not the month's. So are the
  appointments at health centres, whatever their name says ("1 ano"). Only the surgery list is the one at the end of the month.
- The lists do not come out on the same day. The page uses the last month that all the hospital lists have reached.
- Taking one month from the next gives false figures for several hospitals, which send a month late and doubled.
- "Not very urgent" is green and blue in the Manchester triage. People with no colour on record are left out, and the poster says so
  when they are 5% or more.
- The family doctor figure leaves out people who chose not to have one, as the source does. It starts in July 2026, under rules that make it
  not comparable with earlier figures.
- Breast screening is left out: its percentage starts again every January, so it says nothing in the middle of a year.
- Weight, back pain and smoking are INE's National Health Survey, done every six years.
  When the API does not have smoking yet, the page leaves that poster out; the next build after it arrives brings it back.
