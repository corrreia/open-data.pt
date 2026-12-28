import { describe, expect, it } from "vitest";
import { join, pack, type Point, thin } from "../bake/lines.ts";
import { addressIn, routeName, titled } from "../bake/places.ts";
import { sunTimes } from "../src/sun.ts";

describe("the bake", () => {
  it("joins the pieces of a route, whichever way each was drawn", () => {
    const joined = join([
      [
        [-8, 39],
        [-8.01, 39],
      ],
      [
        [-8.02, 39],
        [-8.01, 39],
      ],
    ]);
    expect(joined).toHaveLength(1);
    // The point where two pieces meet is there twice.
    expect([...new Set(joined[0]?.map(([x]) => x))].toSorted((a, b) => b - a)).toEqual([-8, -8.01, -8.02]);
  });

  it("thins a line and keeps its ends", () => {
    const line = Array.from({ length: 500 }, (_, i): Point => [-8 + i / 1000, 39 + Math.sin(i / 20) / 100]),
      thinned = thin(line, 40);
    expect(thinned.length).toBeLessThanOrEqual(40);
    expect([thinned[0], thinned.at(-1)]).toEqual([line[0], line.at(-1)]);
    expect(pack(thinned).length % 2).toBe(0);
  });

  it("cleans the names routes come with", () => {
    expect(routeName("Ecovia do Rio Lima / Cycling")).toBe("Ecovia do Rio Lima");
    expect(routeName("Azueira, Rota do Vinho on AllTrails")).toBe("Azueira, Rota do Vinho");
    expect(titled("PRAIA DA ROCHA")).toBe("Praia da Rocha");
  });

  it("takes only a web address from a field of contacts", () => {
    expect(addressIn("www.example.pt")).toMatch(/^https?:\/\/www\.example\.pt/u);
    expect([addressIn(null), addressIn("não tem")]).toEqual([undefined, undefined]);
  });
});

describe("the sun", () => {
  it("sets in Lisbon when the almanac says, to a few minutes", () => {
    const minutes = (date: Date): number => date.getUTCHours() * 60 + date.getUTCMinutes();
    expect(Math.abs(minutes(sunTimes(new Date(2026, 11, 29), 38.72, -9.14).set) - (17 * 60 + 23))).toBeLessThan(4);
    expect(Math.abs(minutes(sunTimes(new Date(2026, 5, 21), 38.72, -9.14).set) - (20 * 60 + 5))).toBeLessThan(4);
  });
});
