# casas.open-data.pt

`homes.open-data.pt` is the same site in English. Both addresses are in `apps/casas/wrangler.jsonc`.

What home a monthly income buys in each municipality of Portugal. `apps/casas/` is a site of static files, like
`apps/dinheiro/`: a few lines of Worker to pick the language, no database, and no source other than open-data.pt's public API.

## What it looks like, and why

It opens on the map, which answers one question for a monthly income: where a T2 is within reach, in three colours. Tapping a
municipality, or typing its name, goes inside the home that the money buys there, drawn at true scale with the furniture that
fits, so that the number of square metres can be seen. The first version also opened on the map, with parishes, past prices
and a chart on it, and it was confusing: keep the map to its one question, and the rest behind a button.

- A house has its own address (`/#braga`), and the browser's back button returns to the map.
- When the money does not reach a T2, a button leads to the nearest municipality where it does.
- Only eleven towns carry a house on the map, all enlarged by the same amount so that they compare. With a mouse, any other
  says its name and size.
- The islands are brought closer, each at its true size. IPMA's outlines have no municipalities, so an island town is a disc.
- `src/plan.ts` turns square metres into rooms, walls and furniture, `src/pieces.ts` builds the furniture and `src/world.ts`
  draws with three.js, only while something moves.

## Where its numbers come from

- **Prices and outlines are baked** by `pnpm --filter @open-data-pt/casas bake` into `public/data.json`, which is checked in because
  they change once a year. Run it when INE publishes a new year of `ine-median-home-sale-price`: it takes the newest by itself.
  Outlines are DGT's, the towns' positions Overture Maps' (OpenStreetMap, ODbL) and the islands' shores IPMA's.
- **The interest rate is asked of the API when the page opens**: `ine-housing-loan-interest-rate-series`, loans signed in the last three
  months to buy a home (`PT:1:3`). While the API does not answer, the page starts from 3% and says that it is an assumption.
- The sizes from T0 to T5 are not data: they are the smallest the law allows (RGEU, article 67).
- A third of the income, 30 years and a 10% deposit are starting points, and anyone can change them in the sums.

## Two languages

As in [dinheiro](dinheiro.md): each address speaks one language, `src/worker.ts` answers with the page in it, and `en` in
`src/words.ts` has the type of `pt`. The link to the other language carries what was chosen, because what a browser keeps
for one address the other cannot read.

To try it: `pnpm --filter @open-data-pt/casas dev`, with English at `http://homes.localhost:5173`. `VITE_OPEN_DATA_API` names
another kernel for the page and `OPEN_DATA_API` for the bake.
