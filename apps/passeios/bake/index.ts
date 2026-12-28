/**
 * Makes what the page reads, `public/data/`, from open-data.pt: `pnpm --filter @open-data-pt/passeios bake`. The places and
 * the roads change slowly, so the result is checked in and made again when it is worth it. The forecast is not here: the page asks for it.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import type { Places } from "../src/places.ts";
import { cellOf, distance, FAR } from "../src/roads.ts";
import { read } from "./api.ts";
import { Network, type Road } from "./network.ts";
import { gather } from "./places.ts";

/** Nobody drives longer than this between two stops of one day. */
const LIMIT_MINUTES = 118;
/** Places closer than this share a row of the table. */
const SHARED_KM = 0.7;
/** Minutes for each kilometre between a place and the nearest road we have. */
const LANE = 3;
/** Beaches further than this from any road are not driven to, or are not where their source says. */
const NO_ROAD_KM = 2;
/** Beaches only a boat reaches: the islands off the eastern Algarve and the islet of Vila Franca. No product says so. */
const BY_BOAT = /^Ilhéu|Barreta|Farol|Culatra|Armona|Fuseta - Mar|Ilha de Tavira|Terra Estreita|Barril|Cabanas - Mar|Fábrica - Mar/;

const { towns, places, outline } = await gather();
const roads: Road[] = [];
for (const kind of ["main", "secondary", "tertiary", "minor"]) for (const road of await read<Road>(`overture-${kind}-roads`)) roads.push(road);
const network = new Network(roads);
console.log(`${roads.length} roads, ${network.size} nodes`);

const reachable = places.filter((p) => {
  if (p.k !== "p" && p.k !== "s") return true;
  const byBoat = (p.a < 37.2 || p.n.startsWith("Ilhéu")) && BY_BOAT.test(p.n);
  if (!byBoat && network.snap([p.o, p.a]).km <= NO_ROAD_KM) return true;
  console.log(`no way there by car: ${p.n} (${p.c})`);
  return false;
});

const rows: { o: number; a: number }[] = [];
const rowOf = (at: { o: number; a: number }): number => {
  let nearest = -1,
    least = SHARED_KM;
  rows.forEach((row, i) => {
    const away = distance(row, at);
    if (away < least) {
      least = away;
      nearest = i;
    }
  });
  return nearest >= 0 ? nearest : rows.push({ o: at.o, a: at.a }) - 1;
};
const result: Places = {
  towns: towns.map((town) => ({ ...town, h: rowOf(town) })),
  places: reachable.map((place) => ({ ...place, h: rowOf(place) })),
  outline,
};

const snaps = rows.map((row) => network.snap([row.o, row.a]));
const goals = snaps.map((snap) => snap.node);
const from = goals.map((node) => network.minutesFrom(node, goals, LIMIT_MINUTES));
const table = new Uint8Array(cellOf(rows.length, 0));
for (let a = 1; a < rows.length; a++) {
  for (let b = 0; b < a; b++) {
    // The way there and the way back differ a little, and one number is kept for both.
    const minutes = (from[a][b] + from[b][a]) / 2 + (snaps[a].km + snaps[b].km) * LANE;
    table[cellOf(a, b)] = minutes < FAR - 1 ? Math.ceil(minutes) : FAR;
  }
}

const target = resolve(import.meta.dirname, "../public/data");
mkdirSync(target, { recursive: true });
writeFileSync(resolve(target, "places.json"), JSON.stringify(result));
writeFileSync(resolve(target, "drives.bin"), gzipSync(table, { level: 9 }));
console.log(`${result.towns.length} towns, ${result.places.length} places, ${rows.length} rows in the table`);
