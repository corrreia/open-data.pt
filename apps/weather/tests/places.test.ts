import { describe, expect, it } from "vitest";
import { nearest, PLACES } from "../src/places.ts";

const place = (slug: string) => {
  const found = PLACES.find((each) => each.slug === slug);
  if (found === undefined) throw new Error(`no ${slug}`);
  return found;
};

describe("PLACES", () => {
  it("holds all 308 municipalities, each with an address of its own", () => {
    expect(PLACES).toHaveLength(308);
    expect(new Set(PLACES.map((each) => each.slug)).size).toBe(308);
    expect([place("lagoa").district, place("lagoa-sao-miguel").district]).toEqual(["Faro", "Ilha de São Miguel"]);
  });

  it("puts each under the area IPMA warns it by", () => {
    expect(["lisboa", "braganca", "porto-moniz", "corvo"].map((slug) => place(slug).area)).toEqual(["LSB", "BGC", "MCN", "AOC"]);
  });
});

describe("nearest", () => {
  it("takes the closest, but never from across the sea", () => {
    const towns = [place("porto"), place("coimbra"), place("funchal")];
    expect(nearest(place("aveiro"), towns)?.item.name).toBe("Coimbra");
    expect(nearest(place("machico"), towns)?.item.name).toBe("Funchal");
    expect(nearest(place("horta"), towns)).toBeUndefined();
  });
});
