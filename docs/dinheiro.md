# dinheiro.open-data.pt

The same site also answers at `money.open-data.pt`. Both addresses are in `apps/dinheiro/wrangler.jsonc`.

Which organisations receive public money in Portugal, how much, from whom and what for. `apps/dinheiro/` is a site of
static files, like `apps/weather/`: no Worker code, no database, and no source other than open-data.pt's public API.

## How it gets its data

`bake.ts` reads every `igf-public-subsidies-<year>` product and `base-procurement-entities` from the API and writes
about 12,000 small JSON files under `public/data/`, which Vite copies into the build. A page reads one or two of them.
They are not checked in: `pnpm build:dinheiro` bakes and builds, and must run where the site is deployed. It fails
while open-data.pt does not serve the lists, so the feeds have to be live before the site's first deploy. It also
fails when a year is missing; a new year is added to `YEARS` with its feed. The site shows new lists after its next build.

To try it: `pnpm build:dinheiro`, then `pnpm --filter @open-data-pt/dinheiro dev`. `OPEN_DATA_API` names another kernel.

## Rules for what it says

- It states what a body reported, with the list it came from, and accuses nobody. No scores, no flags, no ranking of
  the associations that received the most.
- No person is listed as a recipient: the API does not serve those rows (see [IGF](publishers/igf.md)). A purpose is
  free text written by the giver and may still mention someone: the feed drops only those that name a
  person after a role such as "utente" or "atleta".
- Guarantees are never added to money given, and contracts won are shown apart from subsidies.
- What is deduced, such as the kind of organisation, says so. Every page offers a way to ask for a correction.
