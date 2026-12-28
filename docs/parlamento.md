# parlamento.open-data.pt

`parliament.open-data.pt` is the same site in English. Both addresses are in `apps/parlamento/wrangler.jsonc`.

You are the 231st member of a chamber of 230. You vote on eleven proposals Parliament really voted on, the room raises its
paddles to show how it went, and at the end the groups walk up to you: whoever voted like you most often stands nearest.

## What it says, and what it does not

- `bake.ts` reads four products of open-data.pt's public API (votes, initiatives, plenary attendance and mandates) and writes
  `public/votes.json`, which is not committed. Nothing is read while someone uses the page, so it is as recent as the last build.
- Votes are recorded by group. A person is shown apart from their group only where the record names them; where it gives only
  a number, the page says the number. A group weighs all its seats that day, less whoever voted apart. Counted so, 2,093 of
  the 2,103 votes with detail (December 2026) give the result Parliament recorded.
- The eleven questions are one proposal from each of the ten groups and one from the Government, each at its first plenary
  vote (`src/questions.ts`). They put the official title in everyday words. Who proposed it is said only after you vote.
- A group with no recorded position in a vote is left out of that comparison, so the totals can differ between groups.
- Attendance comes with the reason for each absence, including illness and bereavement. The page does not show it, and
  `bake.ts` does not keep it.
- The order of the groups follows the seating reported in June 2025; the seat of each person within a group is not
  published, and the page says so.

## Drawing

`src/stage.ts` draws with three.js and only while something moves. On the open floor, distance is agreement
(`reach` in `src/layout.ts`). Above 900 px the card stands beside the room, below that under it.

## Running it

`pnpm build:parlamento` bakes and builds. Then `pnpm --filter @open-data-pt/parlamento dev`. In the cloud container `bake.ts` needs
`NODE_USE_ENV_PROXY=1`.
