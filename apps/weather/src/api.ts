/**
 * Everything the site shows, read in the browser from open-data.pt's public API. open-data.pt
 * serves IPMA's rows as IPMA publishes them; this file only says what shape each product's rows
 * have and reads them. Whatever is worked out from them is worked out by the page that shows it.
 */

import { shared, sharedBy } from "./lib/data.ts";

/** open-data.pt, or a kernel run with `pnpm dev` when the build is given `VITE_OPEN_DATA_API`. */
const API = `${import.meta.env["VITE_OPEN_DATA_API"] ?? "https://open-data.pt"}/api/products`;

async function read<Row>(path: string): Promise<Row[]> {
  const answer = await fetch(`${API}/${path}`);
  if (answer.status === 429) throw new Error("open-data.pt recebeu demasiados pedidos desta rede: espere um minuto");
  if (!answer.ok) throw new Error(`open-data.pt respondeu ${answer.status}`);
  // SAFETY: every list open-data.pt answers is `{ data: [...] }`, and each caller names the product whose rows it reads.
  return ((await answer.json()) as { data: Row[] }).data;
}

/** One value of a series at one time. */
export interface SeriesPoint {
  seriesKey: string;
  eventTime: string;
  value: number;
  unit: string;
}

/** `ipma-forecast-daily`: one city on one day. */
export interface CityForecast {
  cityId: string;
  city: string;
  latitude: number;
  longitude: number;
  forecastDate: string;
  weatherType: string;
  weatherTypeId: string;
  minimumTemperature: number | null;
  maximumTemperature: number | null;
  precipitationProbability: number | null;
  windDirection: string | null;
  windSpeedClass: string | null;
}

/** `ipma-warnings`: one warning for one area, of one kind, over one period. */
export interface Warning {
  areaCode: string;
  type: string;
  level: string;
  startTime: string;
  endTime: string;
  text: string | null;
}

/** `ipma-stations-latest`: a station and what it last measured. */
export interface StationReading {
  stationId: string;
  stationName: string;
  latitude: number;
  longitude: number;
  observationTime: string;
  temperature: number | null;
  humidity: number | null;
  windSpeed: number | null;
  windDirection: string | null;
  precipitation: number | null;
  pressure: number | null;
  radiation: number | null;
}

/** `ipma-sea-forecast`: one stretch of coast on one day. */
export interface SeaForecast {
  locationId: string;
  location: string;
  latitude: number;
  longitude: number;
  forecastDate: string;
  waveDirection: string | null;
  wavePeriodMin: number | null;
  wavePeriodMax: number | null;
  totalSeaMin: number | null;
  totalSeaMax: number | null;
  waveHeightMin: number | null;
  waveHeightMax: number | null;
  seaSurfaceTemperatureMin: number | null;
  seaSurfaceTemperatureMax: number | null;
}

/** `ipma-uv-index`: the UV index forecast for one place on one day. */
export interface UvForecast {
  locationId: string;
  location: string;
  latitude: number;
  longitude: number;
  date: string;
  period: string | null;
  uvIndex: number;
}

/** `ipma-fire-risk`: a municipality's rural fire danger on one day. */
export interface FireRisk {
  municipalityCode: string;
  latitude: number;
  longitude: number;
  riskLevel: number;
  riskLabel: string;
  forecastDate: string;
}

/** `ipma-earthquakes`. */
export interface Earthquake {
  id: string;
  time: string;
  latitude: number;
  longitude: number;
  magnitude: number | null;
  depth: number | null;
  region: string | null;
  sensed: string | boolean | null;
}

/** `ipma-lightning-discharges`. */
export interface Discharge {
  occurredAt: string;
  region: string;
  type: string;
  peakCurrent: number | null;
  latitude: number;
  longitude: number;
}

export interface Species {
  specie_c: string;
  specie_s: string;
  classification: string | null;
}

/** `ipma-shellfish-restrictions`: a production zone and which species may be gathered there. */
export interface ShellfishZone {
  zoneCode: string;
  name: string;
  region: string;
  status: string;
  openSpecies: Species[];
  closedSpecies: Species[];
  latitude: number | null;
  longitude: number | null;
}

/** `eumetsat-mtg-active-fires`: a pixel, some 2.5 km across, that Meteosat saw burning in one of its scans. */
export interface FireSighting {
  detectedAt: string;
  region: string;
  /** `likely` or `possible`. */
  certainty: string;
  latitude: number;
  longitude: number;
}

/** `infoagua-reservoirs`, as much of it as is used here. */
interface ReservoirRecord {
  station: string;
  name: string;
  basin: string;
  latitude: number;
  longitude: number;
  capacityHm3: number;
}

/** A reservoir and the water last read in it. */
export interface Reservoir extends ReservoirRecord {
  readAt: string;
  storedHm3: number;
  /** How full it is, from nought to one. */
  full: number;
}

export const readForecasts = shared((): Promise<CityForecast[]> => read("ipma-forecast-daily/records/all"));
export const readWarnings = shared((): Promise<Warning[]> => read("ipma-warnings/records?limit=500"));
export const readStations = shared((): Promise<StationReading[]> => read("ipma-stations-latest/records?limit=500"));
export const readSea = shared((): Promise<SeaForecast[]> => read("ipma-sea-forecast/records/all"));
export const readUv = shared((): Promise<UvForecast[]> => read("ipma-uv-index/records/all"));
export const readEarthquakes = shared((): Promise<Earthquake[]> => read("ipma-earthquakes/records?limit=500"));
export const readDischarges = shared((): Promise<Discharge[]> => read("ipma-lightning-discharges/records?limit=500"));
export const readLightningHours = shared((): Promise<SeriesPoint[]> => read("ipma-lightning-hourly/series?limit=1000"));
export const readShellfish = shared((): Promise<ShellfishZone[]> => read("ipma-shellfish-restrictions/records?limit=100"));
export const readFireRisk = shared((): Promise<FireRisk[]> => read("ipma-fire-risk/records/all"));

/** One place's ultraviolet index, day by day: IPMA's file goes back months, and a place's own share of it is small. */
export const readUvAt = sharedBy((locationId): Promise<UvForecast[]> => read(`ipma-uv-index/records?where=locationId:${encodeURIComponent(locationId)}&limit=500`));
export const readFireRiskAt = sharedBy((code): Promise<FireRisk[]> => read(`ipma-fire-risk/records?where=municipalityCode:${encodeURIComponent(code)}`));

const HOUR_MS = 3_600_000;

/**
 * One series over its last hours, oldest first, from open-data.pt's history: the current series
 * holds only the last few hours of so many stations. It ends on a whole hour, so everyone who asks
 * within the hour is given the same cached answer.
 */
async function readSeries(product: string, seriesKey: string, hours: number): Promise<SeriesPoint[]> {
  const end = Math.ceil(Date.now() / HOUR_MS) * HOUR_MS;
  const from = new Date(end - hours * HOUR_MS).toISOString();
  const query = new URLSearchParams({ seriesKey, from, to: new Date(end).toISOString(), limit: "200" });
  const points = await read<SeriesPoint>(`${product}/series/range?${query}`);
  return points.toSorted((a, b) => a.eventTime.localeCompare(b.eventTime));
}

/** One station's last day of one measure, as `station:measure`. */
export const readStationDay = sharedBy((seriesKey) => readSeries("ipma-observations", seriesKey, 25));

/** A mainland municipality's last thirty days: each day's highest and lowest temperature, and its rain. */
export const readMunicipalMonth = sharedBy(async (code) => {
  const month = 31 * 24;
  const [highs, lows, rain] = await Promise.all([
    readSeries("ipma-municipal-temperature", `${code}:maximum-temperature`, month),
    readSeries("ipma-municipal-temperature", `${code}:minimum-temperature`, month),
    readSeries("ipma-municipal-precipitation", `${code}:total-precipitation`, month),
  ]);
  return { highs, lows, rain };
});

const SCAN_MS = 10 * 60_000;

/** Every fire the satellite saw in the last day and a bit. The window moves only as often as the satellite scans, so its answer can be kept that long. */
export const readFireSightings = shared((): Promise<FireSighting[]> => {
  const to = Math.ceil(Date.now() / SCAN_MS) * SCAN_MS;
  const query = new URLSearchParams({ from: new Date(to - 30 * HOUR_MS).toISOString(), to: new Date(to).toISOString(), limit: "500" });
  return read(`eumetsat-mtg-active-fires/events?${query}`);
});

/** The reservoirs, each with its last reading: some are read every day and some every few weeks. */
export const readReservoirs = shared(async (): Promise<Reservoir[]> => {
  const [reservoirs, points] = await Promise.all([read<ReservoirRecord>("infoagua-reservoirs/records?limit=500"), read<SeriesPoint>("snirh-reservoir-storage/series?limit=1000")]);
  const last = new Map<string, SeriesPoint>();
  for (const point of points) if (point.eventTime > (last.get(point.seriesKey)?.eventTime ?? "")) last.set(point.seriesKey, point);
  return reservoirs.flatMap((reservoir) => {
    const point = last.get(reservoir.station);
    if (point === undefined || !(reservoir.capacityHm3 > 0)) return [];
    const storedHm3 = point.value / 1000;
    return [{ ...reservoir, readAt: point.eventTime, storedHm3, full: Math.min(1, storedHm3 / reservoir.capacityHm3) }];
  });
});
