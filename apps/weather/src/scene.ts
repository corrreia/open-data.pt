import { type Measured, skyAt } from "./world/weather.ts";
import type { Weather } from "./world/world.ts";
import type { CityForecast } from "./api.ts";
import { COMPASS } from "./format.ts";
import type { Here } from "./here.ts";
import { sunPosition } from "./sun.ts";

/** What the world is to look like over a place: as it is measured there now, or as a day to come is forecast. */

/** What IPMA's words for the wind's strength come to, in kilometres an hour. */
const BLOWS = new Map([
  ["Fraco", 9],
  ["Moderado", 25],
  ["Forte", 45],
  ["Muito forte", 65],
]);
const HOUR_MS = 3_600_000;

/** The early afternoon of a date, when a day is most like its forecast. */
export function middayOf(date: string): Date {
  return new Date(Date.parse(`${date}T13:30:00Z`));
}

export function weatherNow(here: Here): Partial<Weather> {
  const { place, readings, now, today } = here;
  const wind = readings.get("wind-speed");
  const radiation = readings.get("radiation");
  const measured: Measured = { rain: readings.get("precipitation")?.value, radiation: radiation?.value, temperature: readings.get("temperature")?.value };
  // Radiation is a sum over the hour that ends at its reading: it is weighed against the sun of the middle of that hour.
  const lit = (radiation === undefined ? now.getTime() : Date.parse(radiation.station.observationTime)) - HOUR_MS / 2;
  const day = here.days.find((each) => each.forecastDate === today);
  return {
    ...skyAt(day?.weatherTypeId, measured, sunPosition(new Date(lit), place.longitude, place.latitude), here.lightning),
    temperature: measured.temperature ?? 15,
    wind: wind?.value ?? 10,
    windFrom: COMPASS.get(wind?.station.windDirection ?? "")?.degrees ?? 300,
  };
}

export function weatherOn(day: CityForecast): Partial<Weather> {
  return {
    ...skyAt(day.weatherTypeId, undefined, sunPosition(middayOf(day.forecastDate), day.longitude, day.latitude), false),
    temperature: day.maximumTemperature ?? 15,
    wind: BLOWS.get(day.windSpeedClass ?? "") ?? 10,
    windFrom: COMPASS.get(day.windDirection ?? "")?.degrees ?? 300,
  };
}
