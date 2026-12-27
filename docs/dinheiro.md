# dinheiro.open-data.pt

The same site also answers at `money.open-data.pt`. Both addresses are in `apps/dinheiro/wrangler.jsonc`.

Which organisations receive public money in Portugal, how much, from whom and what for. `apps/dinheiro/` is a site of
static files, like `apps/weather/`: no Worker code, no database, and no source other than open-data.pt's public API.

## What it looks like, and why

A 100-euro note, cut. Every page asks one question and answers it with the same drawing: of each 100 euros, who got how
many. A giver's note comes first and is cut towards those it went to; a receiver's comes last, put together from those
it came from. It lies down on a wide screen and stands on a phone. Every name on it leads to that organisation's own note, which is how the money is followed.

- The home page is already an answer, for Torres Vedras until another council is chosen inside the question.
- Yellow is money given (`apoio`), blue is money paid under a contract, on every page. The larger of the two comes first.
- A piece is as long as its share. The five largest are named and the others share the last piece. `src/share.ts` does the
  sums and `src/note.tsx` cuts.
- The note (`src/engraving.tsx`) has the proportions of a 100-euro note, 147 by 77 mm, and is a drawing of ours after the
  design the ECB chose in December 2026. The ECB's images of it may not be "altered, adapted, incorporated into
  other designs" without its written permission
  ([terms](https://www.ecb.europa.eu/services/data-protection/privacy-statements/html/ecb.terms_use_design_proposals.en.html)),
  and one of
  a note in circulation must carry "SPECIMEN" across it, at no more than 72 dpi (Decision ECB/2013/10).

## How it gets its data

Two ways, by what the question needs:

- **One organisation is asked of the API when its page opens.** `readRecipient` in `src/data.ts` sends one request per
  list, `/records?idPrefix=<NIF>-`, and one for its public contracts. The lists' ids start with the recipient's tax
  number and the API keeps records in id order, so each answer reads one or two stored chunks out of about a hundred,
  and none of them counts against the API's stricter limit. Nothing about the organisation is kept here.
- **Its contracts are asked for with it.** One request per year of `CONTRACT_YEARS` (`src/format.ts`), all at once:
  `/records?idPrefix=<NIF>-` on `base-contracts-<year>`. One request answers 500; the largest winner has about 10,000 in
  all and takes some thirty.
- **Finding one, and what each body gave, is baked.** Searching by a word of a name and adding up by giver take the
  whole of the lists, a million rows that change once a year. `bake.ts` reads them before the build and writes about
  11,000 small JSON files (49 MB) under `public/data/`, which Vite copies into the build. They are not checked in.

`pnpm build:dinheiro` bakes and builds, and must run where the site is deployed. It fails while open-data.pt does not
serve every list in `YEARS`, so the feeds have to be live before the site's first deploy, and a new year is added there
with its feed. Search and totals show a new list after the next build; an organisation's page shows it at once if its
year was already there.

A database was considered and left out: the chunks are already sorted files with the first and last id of each, which is
the index this needs, and a D1 copy would have to be kept in step with every collection. Reading the Parquet files by
byte range from the browser takes several round trips per list and counts against the stricter limit.

To try it: `pnpm build:dinheiro`, then `pnpm --filter @open-data-pt/dinheiro dev`. `OPEN_DATA_API` names another kernel for
the bake, and `VITE_OPEN_DATA_API` for the pages.

## Rules for what it says

- It states what a body reported, with the list it came from, and accuses nobody. No scores, no flags, no ranking of
  the associations that received the most.
- No person is listed as a recipient: the API does not serve those rows (see [IGF](publishers/igf.md) and [IMPIC](publishers/impic.md)). A purpose is
  free text written by the giver, and so is what a contract is for; either may still mention someone: the feeds drop
  only those that name a person after a role such as "utente" or "atleta".
- Guarantees are never added to money given, and contracts won are shown apart from subsidies. The search lists whoever
  only won contracts, from IMPIC's register, after those given money.
- What is deduced, such as the kind of organisation, says so. Every page offers a way to ask for a correction.
