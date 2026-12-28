import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { plan, type Schedule, stay, swap, type Wish } from "../src/day.ts";
import type { Places } from "../src/places.ts";
import { seeded } from "../src/random.ts";
import { driveOn } from "../src/roads.ts";

const file = (name: string) => readFileSync(new URL(`../public/data/${name}`, import.meta.url));
// SAFETY: `bake/index.ts` writes this file from a value of this type.
const { towns, places } = JSON.parse(file("places.json").toString()) as Places;
const drive = driveOn(gunzipSync(file("drives.bin")));

/** A day out from a town: in December, or in July when it is `warm`. */
function wishFrom(town: string, warm: boolean, seed = 1): Wish {
  const home = towns.find((t) => t.n === town);
  if (home === undefined) throw new Error(`no ${town}`);
  return {
    places,
    home,
    drive,
    limit: 60,
    mood: "all",
    warm,
    rain: false,
    monday: false,
    start: 570,
    set: warm ? 1260 : 1035,
    random: seeded(seed),
    avoid: new Set(),
  };
}

function planned(wish: Wish): Schedule {
  const day = plan(wish);
  if (day === null) throw new Error("no day");
  return day;
}

/** What has to hold in any day: each hour follows from the one before, and there is one lunch. */
function expectHoursToAdd(wish: Wish, day: Schedule): void {
  let now = day.start;
  for (const [i, stop] of day.stops.entries()) {
    expect(stop.drive).toBe(wish.drive(day.stops[i - 1]?.p ?? wish.home, stop.p));
    expect(stop.arrive).toBe(now + stop.drive);
    expect(stop.leave).toBe(stop.arrive + stop.visit + (stop.lunch === null ? 0 : 60));
    now = stop.leave;
  }
  expect(day.end).toBe(now + day.back);
  expect(day.stops.filter((stop) => stop.lunch !== null)).toHaveLength(1);
}

describe("a day out", () => {
  it.each(["Lisboa", "Bragança", "Montijo", "Funchal", "Ponta Delgada"])("from %s has hours that add up, in winter and in summer", (town) => {
    for (const warm of [false, true]) {
      const wish = wishFrom(town, warm),
        day = planned(wish);
      expectHoursToAdd(wish, day);
      for (const { p } of day.stops) {
        expect(p.i).toBe(wish.home.i);
        expect(wish.drive(wish.home, p)).toBeLessThanOrEqual(wish.limit);
      }
    }
  });

  it("does not walk or ride after dark, and leaves the beach by the end of the sunset", () => {
    for (let seed = 1; seed <= 5; seed++) {
      const wish = wishFrom("Cascais", false, seed);
      for (const { p, leave } of planned(wish).stops) if ("wbps".includes(p.k)) expect(leave).toBeLessThanOrEqual(wish.set + 15);
    }
  });

  it("changes one stop and keeps the others", () => {
    const wish = wishFrom("Évora", true),
      day = planned(wish),
      other = swap(wish, day, 1);
    expect(other).not.toBeNull();
    if (other === null) return;
    expectHoursToAdd(wish, other);
    expect(other.stops.map((stop, i) => stop.p === day.stops[i]?.p)).toEqual(day.stops.map((_, i) => i !== 1));
  });

  it("walks there and back, unless the route is a loop", () => {
    const route = places.find((p) => p.k === "w");
    if (route === undefined) throw new Error("no walk");
    expect([stay({ ...route, km: 4, loop: undefined }, false), stay({ ...route, km: 8, loop: true }, false)]).toEqual([150, 150]);
  });
});

describe("the drives", () => {
  it.each([
    ["Lisboa", "Évora", 85, 110],
    ["Bragança", "Miranda do Douro", 55, 80],
    ["Lisboa", "Cascais", 25, 45],
  ])("take from %s to %s what they do without traffic", (from, to, least, most) => {
    const [a, b] = [from, to].map((name) => towns.find((t) => t.n === name));
    if (a === undefined || b === undefined) throw new Error("no such town");
    expect(drive(a, b)).toBe(drive(b, a));
    expect(drive(a, b)).toBeGreaterThanOrEqual(least);
    expect(drive(a, b)).toBeLessThanOrEqual(most);
  });

  it("reach some place from every municipality", () => {
    expect(towns).toHaveLength(308);
    expect(towns.filter((town) => !places.some((p) => p.i === town.i && drive(town, p) <= 60)).map((town) => town.n)).toEqual([]);
  });
});
