import { useEffect, useMemo, useState } from "react";
import {
  type CityForecast,
  type Discharge,
  type Earthquake,
  type FireRisk,
  type FireSighting,
  readDischarges,
  readEarthquakes,
  readFireSightings,
  readFireRisk,
  readForecasts,
  readSea,
  readStations,
  readUvAt,
  readWarnings,
  type SeaForecast,
  type StationReading,
  type UvForecast,
  type Warning,
} from "./api.ts";
import { lisbonToday } from "./format.ts";
import { type Read, useRead } from "./lib/data.ts";
import { fresh, MEASURES, type Measure } from "./measures.ts";
import { distanceKm, nearest, type Place } from "./places.ts";
import { known } from "./regions.ts";
import { standing } from "./warnings.ts";

/** Everything known of the weather at one place, gathered from the nearest of each thing IPMA has. */

/** The mountain observatory's forecast is for 1,400 metres up: only the municipality around it is like it. */
const SUMMIT = { city: "Penhas Douradas", reachKm: 10 };
/** Lightning this near, this lately, is overhead. */
const OVERHEAD = { km: 45, ms: 45 * 60_000 };
/** Farther than this a place's coast is not its own. */
export const SHORE_KM = 30;
/** Past this a station says little of the place. */
export const NEAR_KM = 40;

export const dataOf = <Data>(read: Read<Data>): Data | undefined => (read.state === "ready" ? read.data : undefined);

/** The time now, moved on every minute: the sun, the warnings and "today" all follow it. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

interface Reading {
  station: StationReading;
  km: number;
  value: number;
}

/** The nearest station that measured something in the last hours, for each thing measured: many stations measure only some. */
export function nearestReading(place: Place, stations: readonly StationReading[], measure: Measure): Reading | undefined {
  const found = nearest(
    place,
    stations.filter((station) => known(measure.of(station))),
  );
  const value = found === undefined ? undefined : measure.of(found.item);
  return found === undefined || !known(value) ? undefined : { station: found.item, km: found.km, value };
}

export interface Here {
  place: Place;
  now: Date;
  today: string;
  forecastRead: Read<CityForecast[]>;
  stationRead: Read<StationReading[]>;
  /** The place the forecast is for, and how far it is. */
  city: { item: CityForecast; km: number } | undefined;
  /** Today and the days after it. */
  days: CityForecast[];
  stations: StationReading[];
  readings: Map<string, Reading>;
  uv: UvForecast | undefined;
  fire: FireRisk | undefined;
  /** The nearest coast's forecast for today, and how far that coast is. */
  coast: { item: SeaForecast; km: number } | undefined;
  warnings: Warning[];
  /** Whether lightning has just struck nearby. */
  lightning: boolean;
  /** The lightning of the last hours, the last month's earthquakes and the sea off every shore, wherever they are. */
  strikes: readonly Discharge[];
  quakes: readonly Earthquake[];
  sea: readonly SeaForecast[];
  /** Every fire the satellite has seen since yesterday. */
  sightings: readonly FireSighting[];
}

const NONE: never[] = [];

/** A day cannot have been warmer than its high or colder than its low: what has been measured widens what was forecast, which is often for a town some way off. */
export function widened(day: CityForecast, measured: number | undefined): CityForecast {
  const { minimumTemperature: low, maximumTemperature: high } = day;
  if (measured === undefined) return day;
  return { ...day, minimumTemperature: low === null ? null : Math.min(low, measured), maximumTemperature: high === null ? null : Math.max(high, measured) };
}

/**
 * What is known of every place at once follows the map as it is moved. What has to be asked for place
 * by place is only asked for once it is to be read, since open-data.pt answers so many a minute.
 */
export function useHere(place: Place, reading: boolean): Here {
  const now = useNow();
  const today = lisbonToday();
  const forecastRead = useRead("forecasts", readForecasts);
  const stationRead = useRead("stations", readStations);
  const sea = dataOf(useRead("sea", readSea)) ?? NONE;
  const risks = dataOf(useRead("fire-risk", readFireRisk));
  const warnings = dataOf(useRead("warnings", readWarnings));
  const strikes = dataOf(useRead("discharges", readDischarges)) ?? NONE;
  const quakes = dataOf(useRead("quakes", readEarthquakes)) ?? NONE;
  const sightings = dataOf(useRead("sightings", readFireSightings)) ?? NONE;

  const forecasts = (dataOf(forecastRead) ?? []).filter((each) => each.forecastDate >= today);
  const summit = forecasts.find((each) => each.city === SUMMIT.city);
  const nearSummit = summit !== undefined && (nearest(place, [summit])?.km ?? Infinity) < SUMMIT.reachKm;
  const city = nearest(
    place,
    forecasts.filter((each) => nearSummit || each.city !== SUMMIT.city),
  );
  const cityId = city?.item.cityId;
  const asked = reading ? cityId : undefined;
  const uv = dataOf(useRead(`uv:${asked ?? ""}`, () => (asked === undefined ? Promise.resolve([]) : readUvAt(asked))))?.find((each) => each.date === today);

  const all = dataOf(stationRead);
  const stations = useMemo(() => fresh(all ?? [], now.getTime()), [all, now]);
  const readings = useMemo(
    () =>
      new Map(
        MEASURES.flatMap((measure) => {
          const reading = nearestReading(place, stations, measure);
          return reading === undefined ? [] : [[measure.key, reading] as const];
        }),
      ),
    [place, stations],
  );
  const warmth = readings.get("temperature");
  const measured = warmth !== undefined && warmth.km < NEAR_KM ? warmth.value : undefined;
  const days = forecasts
    .filter((each) => each.cityId === cityId)
    .toSorted((a, b) => a.forecastDate.localeCompare(b.forecastDate))
    .map((each) => (each.forecastDate === today ? widened(each, measured) : each));

  return {
    place,
    now,
    today,
    forecastRead,
    stationRead,
    city,
    days,
    stations,
    readings,
    uv,
    fire: risks?.find((each) => each.municipalityCode === place.code && each.forecastDate === today),
    coast: nearest(
      place,
      sea.filter((each) => each.forecastDate === today),
    ),
    warnings: standing(warnings ?? [], now.getTime()).filter((warning) => warning.areaCode === place.area),
    lightning: strikes.some((each) => now.getTime() - Date.parse(each.occurredAt) < OVERHEAD.ms && distanceKm(place, each) < OVERHEAD.km),
    sightings,
    strikes,
    quakes,
    sea,
  };
}
