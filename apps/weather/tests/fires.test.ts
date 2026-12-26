import { describe, expect, it } from "vitest";
import { burningAt } from "../src/fires.ts";
import { damOf } from "../src/reservoirs.ts";

const seen = (detectedAt: string, latitude: number, longitude: number, certainty: string) => ({ detectedAt, latitude, longitude, certainty, region: "Mainland Portugal" });

describe("burningAt", () => {
  const sightings = [
    seen("2026-12-25T17:10:00.000Z", 41.711, -8.239, "possible"),
    seen("2026-12-25T17:20:00.000Z", 41.683, -8.235, "likely"),
    seen("2026-12-25T17:30:00.000Z", 41.712, -8.265, "possible"),
    seen("2026-12-25T17:30:00.000Z", 38.1, -8.0, "possible"),
  ];

  it("takes neighbouring pixels for one fire, as sure as its surest look and as late as its last", () => {
    const fires = burningAt(sightings, Date.parse("2026-12-25T17:45:00Z"));
    expect(fires).toHaveLength(2);
    expect(fires[0]).toMatchObject({ sure: true, seenAt: "2026-12-25T17:30:00.000Z" });
    expect(fires[1]).toMatchObject({ sure: false, latitude: 38.1 });
  });

  it("forgets a fire an hour after it was last seen, and does not know of one before it was", () => {
    expect(burningAt(sightings, Date.parse("2026-12-25T18:31:00Z"))).toHaveLength(0);
    expect(burningAt(sightings, Date.parse("2026-12-25T17:00:00Z"))).toHaveLength(0);
  });
});

describe("damOf", () => {
  it("writes APA's capitals as a name", () => {
    expect(["CASTELO DE BODE", "CRESTUMA-LEVER", "ST.A ÁGUEDA", "S. DOMINGOS", "RÔXO"].map((name) => damOf({ name }))).toEqual([
      "Castelo de Bode",
      "Crestuma-Lever",
      "Santa Águeda",
      "São Domingos",
      "Rôxo",
    ]);
  });
});
