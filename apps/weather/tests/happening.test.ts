import { describe, expect, it } from "vitest";
import { happening } from "../src/map/happening.tsx";

const now = Date.parse("2026-12-27T12:00:00Z");
const quake = (id: string, time: string, magnitude: number, sensed: boolean) => ({ id, time, magnitude, sensed, latitude: 38.7, longitude: -9.1, depth: 5, region: "Lisboa" });
const shore = (forecastDate: string) => ({
  locationId: "1",
  location: "Lisboa, costa",
  latitude: 38.65,
  longitude: -9.31,
  forecastDate,
  waveDirection: "NW",
  wavePeriodMin: 8,
  wavePeriodMax: 10,
  totalSeaMin: 1,
  totalSeaMax: 2,
  waveHeightMin: 1,
  waveHeightMax: 2,
  seaSurfaceTemperatureMin: 14,
  seaSurfaceTemperatureMax: 15,
});
const facts = {
  sightings: [{ detectedAt: "2026-12-27T09:00:00Z", region: "Mainland Portugal", certainty: "likely", latitude: 41.7, longitude: -8.2 }],
  strikes: [],
  quakes: [
    quake("felt", "2026-12-26T12:00:00Z", 1.8, true),
    quake("weak", "2026-12-26T12:00:00Z", 1.8, false),
    quake("strong", "2026-12-27T01:00:00Z", 3.2, false),
    quake("old", "2026-12-20T01:00:00Z", 4, true),
  ],
  sea: [shore("2026-12-27"), shore("2026-12-28")],
  now,
};

describe("happening", () => {
  it("has the last day's fires, the earthquakes worth knowing of and the day's waves", () => {
    expect(happening({ ...facts, date: "2026-12-27", today: true }).map((mark) => mark.id)).toEqual(
      expect.arrayContaining(["fire:41.7:-8.2", "quake:felt", "quake:strong", "shore:Cascais"]),
    );
    expect(happening({ ...facts, date: "2026-12-27", today: true }).filter((mark) => mark.id.startsWith("quake:"))).toHaveLength(2);
  });

  it("knows only the waves of a day to come", () => {
    expect(happening({ ...facts, date: "2026-12-28", today: false }).every((mark) => mark.id.startsWith("shore:") && mark.big === "2")).toBe(true);
    expect(happening({ ...facts, date: "2026-12-29", today: false })).toEqual([]);
  });
});
