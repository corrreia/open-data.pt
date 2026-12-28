import { describe, expect, it } from "vitest";
import { SEATS } from "../src/data.ts";
import { gathering, reach, seats } from "../src/layout.ts";

const SIZES = [1, 3, 6, 1, 1, 58, 89, 9, 2, 60];

describe("the room", () => {
  it("has a seat for each of the 230, none on top of another", () => {
    const all = seats();
    expect(all).toHaveLength(SEATS);
    for (const [index, a] of all.entries()) {
      for (const b of all.slice(index + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.7);
    }
  });
});

describe("the gathering", () => {
  it.each([undefined, 6])("starts each group at the distance its agreement says (centre %s)", (centre) => {
    const agreement = SIZES.map((_, party) => party / 10);
    const groups = gathering(SIZES, agreement, centre);
    expect(groups.map((group) => group.length)).toEqual(SIZES);
    const nearest = groups.map((group) => Math.min(...group.map((spot) => Math.hypot(spot.x, spot.z))));
    const core = centre === undefined ? 0 : 0.42 * Math.sqrt(SIZES[centre] ?? 0);
    nearest.forEach((distance, party) => {
      if (party !== centre) expect(distance).toBeCloseTo(core + reach(agreement[party] ?? 0));
    });
  });
});
