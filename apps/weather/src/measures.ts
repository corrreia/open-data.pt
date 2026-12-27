import { say } from "./language.ts";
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
    name: say("Temperatura", "Temperature"),
    short: say("Temperatura", "Temperature"),
    unit: "°C",
    scale: TEMPERATURE,
    colour: WARM,
    summed: false,
    of: (station) => station.temperature,
  },
  {
    key: "precipitation",
    slug: "chuva",
    name: say("Chuva", "Rain"),
    short: say("Chuva", "Rain"),
    unit: "mm",
    scale: RAIN,
    colour: COOL,
    summed: true,
    of: (station) => station.precipitation,
  },
  {
    key: "wind-speed",
    slug: "vento",
    name: say("Vento", "Wind"),
    short: say("Vento", "Wind"),
    unit: "km/h",
    scale: WIND,
    colour: COOL,
    summed: false,
    of: (station) => station.windSpeed,
  },
  {
    key: "humidity",
    slug: "humidade",
    name: say("Humidade", "Humidity"),
    short: say("Humidade", "Humidity"),
    unit: "%",
    scale: HUMIDITY,
    colour: COOL,
    summed: false,
    of: (station) => station.humidity,
  },
  {
    key: "pressure",
    slug: "pressao",
    name: say("Pressão", "Pressure"),
    short: say("Pressão", "Pressure"),
    unit: "hPa",
    scale: PRESSURE,
    colour: COOL,
    summed: false,
    of: (station) => station.pressure,
  },
  {
    key: "radiation",
    slug: "radiacao",
    name: say("Radiação solar", "Solar radiation"),
    short: say("Radiação", "Radiation"),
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

/** What a station is called where there is only room for its town: IPMA writes the island before some, and after others which of the town's stations it is. */
export const shortName = (name: string): string => name.replace(/^(?:Madeira, |.+ \/ )/u, "").replace(/\s*[(/,].*$/u, "");
