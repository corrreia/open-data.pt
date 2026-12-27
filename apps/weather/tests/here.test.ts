import { describe, expect, it } from "vitest";
import { widened } from "../src/here.ts";

describe("widened", () => {
  // SAFETY: only its two temperatures are read.
  const day = { minimumTemperature: 8, maximumTemperature: 16 } as Parameters<typeof widened>[0];

  it("takes in what has been measured beyond the forecast, and nothing within it", () => {
    expect(widened(day, 5)).toMatchObject({ minimumTemperature: 5, maximumTemperature: 16 });
    expect(widened(day, 18.4)).toMatchObject({ minimumTemperature: 8, maximumTemperature: 18.4 });
    expect(widened(day, 12)).toMatchObject(day);
    expect(widened(day, undefined)).toBe(day);
  });
});
