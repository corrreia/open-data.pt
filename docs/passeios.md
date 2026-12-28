# passeios.open-data.pt

`trips.open-data.pt` is the same site in English. Both addresses are in `apps/passeios/wrangler.jsonc`.

A day out by car: where you leave from, how far you will drive and what you feel like, and it answers with three or four
stops, each with its hours. `apps/passeios/` is a site of static files, like `apps/dinheiro/`: a few lines of Worker to pick
the language, no database, and no source other than open-data.pt's public API.

## What it looks like, and why

The day is a small planet and the car drives round it from stop to stop, with the light of the hour it gets there. What can be
chosen is one sentence at the top. The screen shows one stop at a time.

- `src/day.ts` chooses the day. It tries 1600 combinations, times each one and keeps the one with the fewest bad hours: driving
  over two and a half hours, lunch after a quarter past two, a museum before ten, a walk in the dark.
- `src/planet/` draws with three.js. Routes have their own outline drawn on the ground.
- The address holds the day (`from`, `drive`, `mood`, `on`, `stops`), so a link opens the same stops. `keyOf` in
  `src/address.ts` makes a stop's key from its name and position: when a source moves a place, old links to it plan a new day.

## Where its data comes from

- **Places and drives are baked** by `pnpm --filter @open-data-pt/passeios bake` into `public/data/`, which is checked in because
  places rarely change and it takes a few minutes and about 4 GB of memory. Run it after a new Overture release or a new list of
  beaches. `bake/places.ts` lists the products it reads.
- **Drives are worked out on the road network**, the four `overture-*-roads` products, with each road's class and speed limit and
  slower where junctions are close together. There is no traffic in them. `drives.bin` holds each pair of places once, in
  minutes, up to about two hours, gzipped.
- Municipalities leave from their seat, in `overture-localities`. The middle of a municipality can be 24 km from its town.
- A place with no road near it is left out. Today that is 16 beaches and surf spots, most of them reached only by boat.
- **IPMA's forecast is asked of the API when the page opens.** Without it, the page works and says nothing of the weather.
- No product has the opening hours of museums, spas or monuments: the plan assumes ten to half past five or so.
- Walks, villages, spas and heritage come from Turismo de Portugal, which lists the mainland only. The islands have beaches and
  museums.

Roads and localities are OpenStreetMap's, through Overture Maps, under the ODbL. It asks for credit, which the last stop of the
day gives.

## Two languages

As in [dinheiro](dinheiro.md): each address speaks one language and `src/worker.ts` answers with the page in it. The link to
the other language carries the day.

To try it: `pnpm --filter @open-data-pt/passeios dev`, with English at `http://trips.localhost:5173`. `OPEN_DATA_API` names
another kernel for the bake.
