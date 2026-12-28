/** The day in the address of the page: a link to it opens the same day, in either language. */
import type { Mood } from "./day.ts";
import type { Place, Town } from "./places.ts";

export const RANGES = [35, 60, 95] as const;
export type Range = (typeof RANGES)[number];
export const MOOD_NAMES: readonly Mood[] = ["all", "sea", "walk", "bike", "past", "rest"];
/** IPMA forecasts some days ahead, and nobody plans much further. */
export const DAYS = 7;

export interface Trip {
  /** Name of the municipality left from. */
  town: string;
  range: Range;
  mood: Mood;
  /** Days from today. */
  day: number;
}

export const isoDay = (date: Date): string => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** Noon of a day, counted from another. */
export function dayFrom(today: Date, days: number): Date {
  const date = new Date(today);
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
}

/** Eight or so letters for a place. Places have no id of their own that lasts, so it is made from what they are and where. */
export function keyOf(p: Place): string {
  let hash = 0x811c9dc5;
  for (const character of `${p.k}${p.n}${p.o},${p.a}`) hash = Math.imul(hash ^ (character.codePointAt(0) ?? 0), 0x01000193);
  return (hash >>> 0).toString(36);
}

export function writeTrip(trip: Trip, stops: readonly Place[], today: Date): string {
  return new URLSearchParams({
    from: trip.town,
    drive: String(trip.range),
    mood: trip.mood,
    on: isoDay(dayFrom(today, trip.day)),
    stops: stops.map(keyOf).join("."),
  }).toString();
}

/** What an address or an older visit says of the trip, and whatever it leaves out or gets wrong from `usual`. */
export function readTrip(query: URLSearchParams, usual: Trip, towns: readonly Town[], today: Date): Trip {
  const town = query.get("from"),
    range = Number(query.get("drive")),
    mood = query.get("mood"),
    on = query.get("on"),
    day = Array.from({ length: DAYS }, (_, days) => days).find((days) => isoDay(dayFrom(today, days)) === on);
  return {
    town: towns.find((t) => t.n === town)?.n ?? usual.town,
    range: RANGES.find((r) => r === range) ?? usual.range,
    mood: MOOD_NAMES.find((m) => m === mood) ?? usual.mood,
    day: day ?? usual.day,
  };
}

/** The stops an address names, or none when any of them is gone or is not on the island of `home`. */
export function readStops(query: URLSearchParams, places: readonly Place[], home: Town): Place[] {
  const keys = (query.get("stops") ?? "").split(".").filter((key) => key !== "");
  if (keys.length < 2 || keys.length > 4 || new Set(keys).size < keys.length) return [];
  const wanted = new Map(places.filter((p) => p.i === home.i).map((p) => [keyOf(p), p])),
    stops = keys.map((key) => wanted.get(key)).filter((p) => p !== undefined);
  return stops.length === keys.length ? stops : [];
}
