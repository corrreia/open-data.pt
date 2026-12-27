import type { StationReading } from "./api.ts";
import { HUMIDITY, PRESSURE, RADIATION, RAIN, type Scale, TEMPERATURE, WIND } from "./scales.ts";

/** What IPMA's stations measure every hour. */
export interface Measure {
  /** The measure's name in the series keys of `ipma-observations`. */
  key: string;
  /** Its name in the map's addresses. */
  slug: string;
  name: string;
  short: string;
  unit: string;
  scale: Scale;
  /** What its chart is drawn in. */
  colour: string;
  /** A sum over the hour is drawn as bars; a state at the hour as a line. */
  summed: boolean;
  of(station: StationReading): number | null;
}

const WARM = "var(--chart-warm)";
const COOL = "var(--chart-cool)";

export const MEASURES: readonly Measure[] = [
  {
    key: "temperature",
    slug: "temperatura",
    name: "Temperatura",
    short: "Temperatura",
    unit: "°C",
    scale: TEMPERATURE,
    colour: WARM,
    summed: false,
    of: (station) => station.temperature,
  },
  { key: "precipitation", slug: "chuva", name: "Chuva", short: "Chuva", unit: "mm", scale: RAIN, colour: COOL, summed: true, of: (station) => station.precipitation },
  { key: "wind-speed", slug: "vento", name: "Vento", short: "Vento", unit: "km/h", scale: WIND, colour: COOL, summed: false, of: (station) => station.windSpeed },
  { key: "humidity", slug: "humidade", name: "Humidade", short: "Humidade", unit: "%", scale: HUMIDITY, colour: COOL, summed: false, of: (station) => station.humidity },
  { key: "pressure", slug: "pressao", name: "Pressão", short: "Pressão", unit: "hPa", scale: PRESSURE, colour: COOL, summed: false, of: (station) => station.pressure },
  {
    key: "radiation",
    slug: "radiacao",
    name: "Radiação solar",
    short: "Radiação",
    unit: "kJ/m²",
    scale: RADIATION,
    colour: WARM,
    summed: true,
    of: (station) => station.radiation,
  },
];

/** A station that has said nothing for this long is not telling us about now. */
const FRESH_MS = 3 * 3_600_000;

export const fresh = (stations: readonly StationReading[], now: number): StationReading[] => stations.filter((station) => now - Date.parse(station.observationTime) < FRESH_MS);
