import { describe, expect, it } from "vitest";
import type { CityForecast } from "../src/api.ts";
import { weatherOn } from "../src/scene.ts";

const day: CityForecast = {
  city: "Lisboa",
  forecastDate: "2026-12-28",
  latitude: 38.766,
  longitude: -9.1286,
  minimumTemperature: 9,
  maximumTemperature: 15,
  precipitationProbability: 90,
  weatherTypeId: "6",
  weatherType: "Chuva",
  cityId: "1110600",
  windDirection: "SW",
  windSpeedClass: "Forte",
};

describe("weatherOn", () => {
  it("makes the world as wet, as warm and as windy as the day is forecast", () => {
    const weather = weatherOn(day);
    expect(weather.rain).toBeGreaterThan(0);
    expect(weather).toMatchObject({ temperature: 15, wind: 45, windFrom: 225 });
  });
});
