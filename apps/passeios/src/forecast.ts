import { isoDay } from "./address.ts";
import type { Stop } from "./places.ts";
import { distance } from "./roads.ts";

const API = `${import.meta.env["VITE_OPEN_DATA_API"] ?? "https://open-data.pt"}/api/products`;

/** IPMA's daily forecast for one city. */
export interface CityForecast {
  latitude: number;
  longitude: number;
  forecastDate: string;
  weatherTypeId: number;
  minimumTemperature: number | string;
  maximumTemperature: number | string;
  precipitationProbability: number | string;
  city: string;
}
/** IPMA's daily forecast for one point off the coast. */
export interface SeaForecast {
  latitude: number;
  longitude: number;
  forecastDate: string;
  waveHeightMin: number | string;
  waveHeightMax: number | string;
  seaSurfaceTemperatureMax: number | string;
}

/** The newest rows, or none when the API does not answer soon: a day can be made without a forecast. */
async function read<Row>(product: string): Promise<Row[]> {
  try {
    const response = await fetch(`${API}/${product}/records?limit=100`, { signal: AbortSignal.timeout(2500) });
    if (!response.ok) return [];
    // SAFETY: a record list of open-data.pt; the caller names the product's fields.
    const { data } = (await response.json()) as { data: Row[] };
    return data;
  } catch {
    return [];
  }
}
export const readCities = (): Promise<CityForecast[]> => read("ipma-forecast-daily");
export const readSea = (): Promise<SeaForecast[]> => read("ipma-sea-forecast");

/** The forecast for the day made for the point nearest to a place. */
export function nearest<Row extends CityForecast | SeaForecast>(rows: readonly Row[], place: Pick<Stop, "o" | "a">, date: Date): Row | null {
  let found: Row | null = null,
    least = Infinity;
  for (const row of rows) {
    if (row.forecastDate.slice(0, 10) !== isoDay(date)) continue;
    const km = distance(place, { o: row.longitude, a: row.latitude });
    if (km < least) {
      least = km;
      found = row;
    }
  }
  return found;
}
