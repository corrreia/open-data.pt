/** What `bake.ts` writes, and the one question the page asks open-data.pt's API itself. */
export type Point = [number, number];

export interface Town {
  /** DGT's code of the municipality. The islands' begin at 19. */
  code: string;
  name: string;
  district: string;
  /** Kilometres east and north of the middle of the mainland, or null when the API places nothing there. */
  at: Point | null;
  /** Median price of a square metre, or null where INE publishes none. */
  price: number | null;
  /** Outlines, on the mainland only. */
  rings?: Point[][];
}

export interface Homes {
  /** The year of the prices. */
  year: number;
  towns: Town[];
  islands: { code: string; rings: Point[][] }[];
}

export interface Rate {
  /** Per cent a year. */
  value: number;
  /** As in 2026-11. */
  month: string;
}

const API: string = import.meta.env?.VITE_OPEN_DATA_API ?? "https://open-data.pt";
const DAY = 86_400_000;

export async function readHomes(): Promise<Homes> {
  const answer = await fetch("/data.json");
  if (!answer.ok) throw new Error(`data.json: ${answer.status}`);
  return answer.json();
}

interface RatePoint {
  eventTime: string;
  value: number | null;
}

/** The newest month of a series, whatever order it comes in. */
export function newestRate(points: RatePoint[]): Rate | null {
  let newest: Rate | null = null;
  for (const { eventTime, value } of points) if (value !== null && (!newest || eventTime.slice(0, 7) > newest.month)) newest = { value, month: eventTime.slice(0, 7) };
  return newest;
}

/** INE's rate of loans signed in the last three months (1) to buy a home (3), or null when the API has none. */
export async function readRate(now = Date.now()): Promise<Rate | null> {
  const range = new URLSearchParams({ from: new Date(now - 300 * DAY).toISOString(), to: new Date(now).toISOString(), seriesKey: "PT:1:3" });
  try {
    const answer = await fetch(`${API}/api/products/ine-housing-loan-interest-rate-series/series/range?${range}`);
    if (!answer.ok) return null;
    const page: { data: RatePoint[] } = await answer.json();
    return newestRate(page.data);
  } catch {
    return null;
  }
}
