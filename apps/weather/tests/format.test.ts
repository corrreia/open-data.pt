import { describe, expect, it } from "vitest";
import { decodeTerrain } from "../src/terrain/format.ts";

describe("decodeTerrain", () => {
  it("turns stored steps back into kilometres and metres, and splits points from borders", () => {
    const stored = new Uint16Array([0, 0, 0, 100, 200, 5000, 300, 400, 10]);
    const terrain = decodeTerrain({ bakedAt: "", west: -10, south: 20, stepKm: 0.01, stepMetres: 0.1, points: 2, rings: [2], borders: [1], sources: [] }, stored.buffer);
    expect([...terrain.points]).toEqual([-10, 20, 0, -9, 22, 500]);
    expect([...terrain.borders]).toEqual([-7, 24, 1]);
  });
});
