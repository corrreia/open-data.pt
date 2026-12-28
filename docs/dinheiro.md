# dinheiro.open-data.pt

`money.open-data.pt` is the same site in English. Both addresses are in `apps/dinheiro/wrangler.jsonc`.

Which organisations receive public money in Portugal, how much, from whom and what for. `apps/dinheiro/` is a site of
static files, like `apps/weather/`: a small Worker, no database, and no source other than open-data.pt's public API.

## What it looks like, and why

A whole 100-euro note, with ribbons. Every page asks one question and answers it with the same picture: of each 100 euros,
who got how many. A giver's note comes first and its ribbons run to those it went to; a receiver's comes last, with ribbons
from those it came from. It lies down on a wide screen and stands on a phone. Every name on it leads to that
organisation's own note, which is how the money is followed.

- The home page is already an answer, for Torres Vedras until another council is chosen inside the question: what its
  money was for, one year at a time. A theme opens into who received it, and each of those into what for.
- Nobody publishes themes. `src/theme.ts` works them out from the purpose and, when that says nothing, from the name of who
  received it, and the page says so. Fees a council did not charge are a theme of their own, with a striped ribbon, because
  they are not money handed over.
- The themes were audited in December 2026 against grants read one by one, without seeing the rules' answer. On 490 grants
  that the rules had not been corrected with, they were wrong for 7.5% of the money (give or take 4) and, taking one grant from each of
  the 308 councils, for 6.2% (give or take 3); before the audit it was 15.0% and 13.0%. The reader and the author of the rules were
  the same, and purposes that name several things have no single right answer. To change a rule, read a new sample: the
  one a rule was corrected with always looks better than it is.
- Yellow is money given (`apoio`), blue is money paid under a contract, on every page. The larger of the two comes first.
- A ribbon is as wide at the note as its share. The five largest are named and the others share the last ribbon; themes are all named.
  `src/share.ts` does the sums and `src/note.tsx` draws.
- The note is the ECB's own image of the design it chose in December 2026, at 147 by 77 mm to scale. Its
  [terms](https://www.ecb.europa.eu/services/data-protection/privacy-statements/html/ecb.terms_use_design_proposals.en.html)
  ask for the image to be reproduced accurately, identified as a design proposal and credited to the ECB, and forbid altering
  it. So it is never cut, recoloured or drawn over, and the About page, one tap from the foot of every page, says
  what it is and whose. Do not put that under the note: the screen is for the money.
- The arrow at the top of a page goes back in the browser's history when that is where it leads (`BackLink` in `src/router.tsx`), so
  it finds the list, the tab and the place as they were. A plain link there would lead round in circles. What a page keeps
  for that is in the history entry, not in the address.
- Links to other sites are marked with an arrow (`Outside`), and an unknown address says that it leads nowhere.

## Two languages

- Each address speaks one language. `src/worker.ts` answers `dinheiro.` with `index.html` and `money.` with `en.html`, so
  that search engines and link previews, which may not run the page, get the right one. Its headers name the page's address in the
  other language (`hreflang`). The page takes its language from `<html lang>`.
- Paths are the same at both, so the link at the top changes the language and nothing else. The council and the year are
  in the address for that reason: what a browser remembers for one address the other cannot read.
- Nobody is redirected by the language of their browser.
- What the pages say is in `src/messages/`. `en.tsx` has the type of `pt.tsx`, so a text missing in English does not
  compile. Amounts, dates and years are written by `speech` in `src/text.ts`.
- Names, purposes and contracts stay as they were written, in Portuguese, and are marked as such for screen readers.

## How it gets its data

Two ways, by what the question needs:

- **One organisation is asked of the API when its page opens.** The page sends one request to the site's own Worker,
  `/organisation/<NIF>`, and the Worker asks the public API for every list at the same time (`src/organisation.ts`): six
  years of grants, twelve of contracts and IMPIC's register, each at `/records?idPrefix=<NIF>-`. The lists' ids start with
  the tax number and the API keeps records in id order, so each answer reads one or two stored chunks out of about a hundred.
- **The answer is kept for an hour**, by the `Organisations` entrypoint's cache, and both languages share it. The API may
  have kept a list for an hour too, so a page can be two hours behind it. A failed list fails the whole answer, which is not kept.
- The Worker reads the same addresses as anyone. The API has none that joins lists, and does not need one for this site. It
  asks by address and not through a service binding because one request may start at most 32 Workers that way, and the API takes two for each list.
- One request answers 500 contracts; the largest winner has about 10,000 in all and takes some thirty.
- **Finding one, and what each body gave, is baked.** Searching by a word of a name and adding up by giver take the
  whole of the lists, a million rows that change once a year. `bake.ts` reads them before the build and writes some
  14,000 small JSON files under `public/data/`, which Vite copies into the build. They are not checked in.
- **A list that has not changed is not read again.** Reading them all takes minutes, so each build also publishes a digest
  of every list, `data/lists/<product>.json` (`src/digest.ts`): who gave how much to whom, organisations only. The next
  build takes the digest from the live site when the list's `updatedAt` is the same and `src/digest.ts`,
  `src/format.ts` and `src/theme.ts` are too, and reads the list otherwise. Nothing else decides it, and `BAKE_AFRESH=1` reads them all.

`pnpm build:dinheiro` bakes and builds, and must run where the site is deployed. It fails while open-data.pt does not
serve every list in `YEARS`, so the feeds have to be live before the site's first deploy, and a new year is added there
with its feed. Search and totals show a new list after the next build; an organisation's page shows it at once if its
year was already there.

A database was considered and left out: the chunks are already sorted files with the first and last id of each, which is
the index this needs, and a D1 copy would have to be kept in step with every collection. Reading the Parquet files by
byte range from the browser takes several round trips per list and counts against the stricter limit.

To try it: `pnpm build:dinheiro`, then `pnpm --filter @open-data-pt/dinheiro dev`, with English at
`http://money.localhost:5173`. `OPEN_DATA_API` names another kernel for
the bake, `DINHEIRO_SITE` another site to take digests from, and also for `/organisation/` in `dev`, which Vite answers with the Worker's own code.

## What stands out

`/invulgar/<NIF>` puts five questions to one council's contracts. The home page leads there with a button under the note, which
stays the way in: the site is about where the money goes. `src/signals.ts` has the rules, each with a fixed threshold.

The page shows every case as a sentence and a drawing; the contract, its source and what may explain it open when pressed. Three
signals come first: over the limit, just under it several times, and a single bidder. The other two, grants together with
contracts and nearly all from one council, are common in a small place, so they stay closed at the end as context.

- **Only for the councils in `SIGNAL_COUNCILS`**, whose cases someone has read one by one. Read them before adding one.
- **The law's limits are those in force when the procedure began**, taken from the law the contract names (`regime`): DL 18/2008
  until 2017, DL 111-B/2017 from 2018, DL 177/2026 from October 2026. A contract signed after that last change is given the
  higher limits even if it names the old law.
- **Land clearing against fire, the pandemic and the 2026 storms had limits of their own**, and contracts often cite the
  ordinary article anyway. They are told by their object and are never listed as above the limit.
- **Left out on purpose: the three-year limit on asking the same company** (article 113). It counts from the invitation, whose
  date nobody publishes. In Torres Vedras fewer than ten contracts might be past it, nearly all small.
- **An empty list of bidders is not a list of none.** Only tenders that say who bid are counted.
- **Contracts won by people are not looked at**, because they are not served: in Torres Vedras, one in five.
- The page and the link to it only exist once every year of contracts says what it was based on (`legalBasis`). Until
  then the bake says so in its log and goes on.

## Rules for what it says

- It states what a body reported, with the list it came from, and accuses nobody. No scores and no ranking of
  the associations that received the most. What stands out (below) says "unusual", never more.
- No person is listed as a recipient: the API does not serve those rows (see [IGF](publishers/igf.md) and [IMPIC](publishers/impic.md)). A purpose is
  free text written by the giver, and so is what a contract is for; either may still mention someone: the feeds drop
  only those that name a person after a role such as "utente" or "atleta".
- Guarantees are never added to money given, and contracts won are shown apart from subsidies. The search lists whoever
  only won contracts, from IMPIC's register, after those given money.
- What is deduced, such as the kind of organisation or a theme, says so. Every page offers a way to ask for a correction.
