import { describe, expect, it } from "vitest";
import type { Warning } from "../src/api.ts";
import { byArea, inForce, standing } from "../src/warnings.ts";

const warning = (areaCode: string, level: string, startTime: string, endTime: string): Warning => ({ areaCode, level, startTime, endTime, type: "Vento", text: null });
const NOW = Date.parse("2026-12-26T12:00:00Z");
const LISBON = warning("LSB", "yellow", "2026-12-26T09:00:00Z", "2026-12-26T18:00:00Z");
const PORTO = warning("PTO", "red", "2026-12-27T00:00:00Z", "2026-12-27T06:00:00Z");

describe("standing", () => {
  it("drops green and what has ended, and puts the gravest first", () => {
    const ended = warning("FAR", "orange", "2026-12-25T00:00:00Z", "2026-12-26T11:00:00Z");
    const green = warning("BJA", "green", "2026-12-26T00:00:00Z", "2026-12-29T00:00:00Z");
    expect(standing([LISBON, ended, green, PORTO], NOW)).toEqual([PORTO, LISBON]);
  });
});

describe("byArea and inForce", () => {
  it("keeps the order of what it is given and tells now from later", () => {
    expect([...byArea([PORTO, LISBON, PORTO]).entries()].map(([code, list]) => [code, list.length])).toEqual([
      ["PTO", 2],
      ["LSB", 1],
    ]);
    expect([LISBON, PORTO].map((each) => inForce(each, NOW))).toEqual([true, false]);
  });
});
