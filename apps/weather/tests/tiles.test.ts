import { describe, expect, it } from "vitest";
import { decodeTraffic, NORTH, tileOf, TILE_KM, WEST } from "../src/terrain/tiles.ts";

describe("tileOf", () => {
  it("counts squares east and south from the north-west corner", () => {
    expect(tileOf(WEST + 1, NORTH - 1)).toEqual([0, 0]);
    expect(tileOf(WEST + TILE_KM * 2 + 1, NORTH - TILE_KM - 1)).toEqual([2, 1]);
  });
});

describe("decodeTraffic", () => {
  it("reads each road's own points, one road after another", () => {
    const stored = new Uint16Array([0, 0, 100, 200, 300, 0]);
    expect(decodeTraffic({ stepKm: 0.01, lines: [2, 1] }, stored.buffer)).toEqual([
      [
        [WEST, NORTH],
        [WEST + 1, NORTH - 2],
      ],
      [[WEST + 3, NORTH]],
    ]);
  });
});
