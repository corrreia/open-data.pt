import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { keyOf, readStops, readTrip, type Trip, writeTrip } from "../src/address.ts";
import type { Places } from "../src/places.ts";

// SAFETY: `bake/index.ts` writes this file from a value of this type.
const { towns, places } = JSON.parse(readFileSync(new URL("../public/data/places.json", import.meta.url), "utf8")) as Places;
const TODAY = new Date(2026, 11, 28, 22, 30);
const USUAL: Trip = { town: "Lisboa", range: 60, mood: "all", day: 1 };

describe("the address of a day", () => {
  it("opens the same day again", () => {
    const home = towns.find((t) => t.n === "Lagoa (Açores)");
    if (home === undefined) throw new Error("no such town");
    const trip: Trip = { town: home.n, range: 95, mood: "sea", day: 5 },
      stops = places.filter((p) => p.i === home.i).slice(0, 3),
      query = new URLSearchParams(writeTrip(trip, stops, TODAY));
    expect(query.get("on")).toBe("2027-01-02");
    expect(readTrip(query, USUAL, towns, TODAY)).toEqual(trip);
    expect(readStops(query, places, home)).toEqual(stops);
  });

  it("falls back on the usual where it makes no sense", () => {
    expect(readTrip(new URLSearchParams("from=Atlantis&drive=61&mood=x&on=2020-01-01"), USUAL, towns, TODAY)).toEqual(USUAL);
    const home = towns[0];
    if (home === undefined) throw new Error("no towns");
    for (const stops of ["", "zz.yy", "zz", "a.a"]) expect(readStops(new URLSearchParams({ stops }), places, home)).toEqual([]);
  });

  it("names every place apart", () => {
    expect(new Set(places.map(keyOf)).size).toBe(places.length);
  });
});
