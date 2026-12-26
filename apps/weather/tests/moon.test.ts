import { describe, expect, it } from "vitest";
import { moonPosition } from "../src/moon.ts";
import { sunPosition } from "../src/sun.ts";

const LISBON = [-9.14, 38.72] as const;
const RADIANS = Math.PI / 180;

/** The angle in the sky between the sun and the moon. */
function apart(at: Date): number {
  const sun = sunPosition(at, ...LISBON);
  const moon = moonPosition(at, ...LISBON);
  const cosine =
    Math.sin(sun.elevation * RADIANS) * Math.sin(moon.elevation * RADIANS) +
    Math.cos(sun.elevation * RADIANS) * Math.cos(moon.elevation * RADIANS) * Math.cos((sun.azimuth - moon.azimuth) * RADIANS);
  return Math.acos(cosine) / RADIANS;
}

describe("moonPosition", () => {
  it("stands across the sky from the sun when it is full", () => {
    // Full moon: 2026-12-24 01:28 UTC.
    expect(apart(new Date("2026-12-24T01:28:00Z"))).toBeGreaterThan(174);
  });

  it("covers the sun in the eclipse of 12 August 2026", () => {
    // Deepest over Lisbon at about 18:36 UTC. Parallax, left out here, moves the moon by up to a degree.
    expect(apart(new Date("2026-08-12T18:36:00Z"))).toBeLessThan(1.6);
  });
});
