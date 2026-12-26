import { useEffect, useMemo, useState } from "react";
import {
  type CityForecast,
  type FireRisk,
  type FireSighting,
  readDischarges,
  readFireSightings,
  readFireRiskAt,
  readForecasts,
  readReservoirs,
  readSea,
  readStationDay,
  readStations,
  readUvAt,
  readWarnings,
  type Reservoir,
  type SeaForecast,
  type SeriesPoint,
  type StationReading,
  type UvForecast,
  type Warning,
} from "./api.ts";
import { lisbonToday } from "./format.ts";
import { type Read, useRead } from "./lib/data.ts";
import { fresh, MEASURES, type Measure } from "./measures.ts";
import { distanceKm, nearest, type Place } from "./places.ts";
import { known, regionOf } from "./regions.ts";
import { standing } from "./warnings.ts";

/** Everything known of the weather at one place, gathered from the nearest of each thing IPMA has. */

/** The mountain observatory's forecast is for 1,400 metres up: only the municipality around it is like it. */
const SUMMIT = { city: "Penhas Douradas", reachKm: 10 };
/** Lightning this near, this lately, is overhead. */
const OVERHEAD = { km: 45, ms: 45 * 60_000 };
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
function nearestReading(place: Place, stations: readonly StationReading[], measure: Measure): Reading | undefined {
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
  /** Every fire the satellite has seen since yesterday. */
  sightings: readonly FireSighting[];
  /** The nearest reservoir, where there is one near. */
  reservoir: { item: Reservoir; km: number } | undefined;
  /** The last day at the nearest stations, hour by hour. */
  past: { temperature: SeriesPoint[]; precipitation: SeriesPoint[]; radiation: SeriesPoint[] };
}

/** Past this a reservoir is not this place's. */
const RESERVOIR_KM = 80;

const NONE: SeriesPoint[] = [];
const UNSEEN: FireSighting[] = [];

/** The last day of one measure at the station that has it. */
function useDay(reading: Reading | undefined, key: string): SeriesPoint[] {
  const seriesKey = reading === undefined || reading.km > NEAR_KM ? undefined : `${reading.station.stationId}:${key}`;
  return dataOf(useRead(`day:${seriesKey ?? ""}`, () => (seriesKey === undefined ? Promise.resolve(NONE) : readStationDay(seriesKey)))) ?? NONE;
}

export function useHere(place: Place): Here {
  const now = useNow();
  const today = lisbonToday();
  const forecastRead = useRead("forecasts", readForecasts);
  const stationRead = useRead("stations", readStations);
  const sea = dataOf(useRead("sea", readSea));
  const mainland = regionOf(place.longitude) === "Continente";
  const fires = dataOf(useRead(`fire:${place.code}`, () => (mainland ? readFireRiskAt(place.code) : Promise.resolve([]))));
  const warnings = dataOf(useRead("warnings", readWarnings));
  const discharges = dataOf(useRead("discharges", readDischarges));
  const sightings = dataOf(useRead("sightings", readFireSightings)) ?? UNSEEN;
  const reservoirs = dataOf(useRead("reservoirs", readReservoirs));
  const reservoir = mainland ? nearest(place, reservoirs ?? []) : undefined;

  const forecasts = (dataOf(forecastRead) ?? []).filter((each) => each.forecastDate >= today);
  const summit = forecasts.find((each) => each.city === SUMMIT.city);
  const nearSummit = summit !== undefined && (nearest(place, [summit])?.km ?? Infinity) < SUMMIT.reachKm;
  const city = nearest(
    place,
    forecasts.filter((each) => nearSummit || each.city !== SUMMIT.city),
  );
  const cityId = city?.item.cityId;
  const days = forecasts.filter((each) => each.cityId === cityId).toSorted((a, b) => a.forecastDate.localeCompare(b.forecastDate));
  const uv = dataOf(useRead(`uv:${cityId ?? ""}`, () => (cityId === undefined ? Promise.resolve([]) : readUvAt(cityId))))?.find((each) => each.date === today);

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
  const temperature = useDay(readings.get("temperature"), "temperature");
  const precipitation = useDay(readings.get("precipitation"), "precipitation");
  const radiation = useDay(readings.get("radiation"), "radiation");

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
    fire: fires?.find((each) => each.forecastDate === today),
    coast: nearest(
      place,
      (sea ?? []).filter((each) => each.forecastDate === today),
    ),
    warnings: standing(warnings ?? [], now.getTime()).filter((warning) => warning.areaCode === place.area),
    lightning: (discharges ?? []).some((each) => now.getTime() - Date.parse(each.occurredAt) < OVERHEAD.ms && distanceKm(place, each) < OVERHEAD.km),
    sightings,
    reservoir: reservoir !== undefined && reservoir.km < RESERVOIR_KM ? reservoir : undefined,
    past: { temperature, precipitation, radiation },
  };
}
