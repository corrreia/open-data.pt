import { describe, expect, it } from "vitest";
import type { CityForecast } from "../src/api.ts";
import { brief } from "../src/brief.ts";

const day = (maximumTemperature: number | null, precipitationProbability: number | null): CityForecast => ({
  cityId: "1",
  city: "Aveiro",
  latitude: 40.6,
  longitude: -8.7,
  forecastDate: "2026-12-26",
  weatherType: "Céu limpo",
  weatherTypeId: "1",
  minimumTemperature: 5,
  maximumTemperature,
  precipitationProbability,
  windDirection: "N",
  windSpeedClass: "Fraco",
});

describe("brief", () => {
  it("says when it will rain and when the rain goes", () => {
    expect(brief(day(15, 92), day(15, 10))).toBe("Deve chover hoje: 92 % de probabilidade. Amanhã a chuva é menos provável.");
    expect(brief(day(15, 0), day(16, 80))).toBe("Amanhã deve chover, com 80 % de probabilidade.");
  });

  it("says how the next day's high differs once it would be felt", () => {
    expect(brief(day(19, 0), day(16, 0))).toBe("A máxima desce amanhã para 16°.");
    expect(brief(day(18, 0), day(16, 0))).toBe("Amanhã o tempo fica parecido com o de hoje.");
  });

  it("says only what it knows of a last day", () => {
    expect(brief(day(18, null), undefined)).toBe("");
    expect(brief(day(null, 60), day(null, 60))).toBe("Deve chover hoje: 60 % de probabilidade.");
  });
});
