# dinheiro.open-data.pt

Which organisations receive public money in Portugal, how much, from whom and what for. `apps/dinheiro/` is a site of
static files, like `apps/weather/`: no Worker code, no database, and no source other than open-data.pt's public API.

## How it gets its data

`bake.ts` reads every `igf-public-subsidies-<year>` product and `base-procurement-entities` from the API and writes
about 12,000 small JSON files under `public/data/`, which Vite copies into the build. A page reads one or two of them.
They are not checked in: `pnpm build:dinheiro` bakes and builds, and must run where the site is deployed. It fails
while open-data.pt does not serve the lists, so the feeds have to be live before the site's first deploy. The lists
change about once a year, and the site shows the new ones after its next build.

To try it: `pnpm build:dinheiro`, then `pnpm --filter @open-data-pt/dinheiro dev`. `OPEN_DATA_API` names another kernel.

## Rules for what it says

- It states what a body reported, with the list it came from, and accuses nobody. No scores, no flags, no ranking of
  the associations that received the most.
- No person appears: the API does not serve them (see [IGF](publishers/igf.md)).
- Guarantees are never added to money given, and contracts won are shown apart from subsidies.
- What is deduced, such as the kind of organisation, says so. Every page offers a way to ask for a correction.
