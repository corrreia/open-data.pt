import type { FireSighting } from "./api.ts";
import { distanceKm } from "./places.ts";

/**
 * Fires as the satellite sees them. It looks every ten minutes and its pictures arrive some twenty
 * minutes later; a fire is a handful of neighbouring pixels, seen again at every look.
 */

/** A sighting this old is still of a fire that burns now. */
const LATE_MS = 60 * 60_000;
/** Seen this near one another, two pixels are of one fire. */
const ONE_FIRE_KM = 6;

export interface Burning {
  latitude: number;
  longitude: number;
  /** Whether any look at it was sure. */
  sure: boolean;
  /** When it was last seen. */
  seenAt: string;
}

/** The fires seen in the hour before a moment, each once, the surest first. */
export function burningAt(sightings: readonly FireSighting[], at: number): Burning[] {
  const fires: Burning[] = [];
  const recent = sightings
    .filter((each) => Date.parse(each.detectedAt) <= at && at - Date.parse(each.detectedAt) < LATE_MS)
    .toSorted((a, b) => Number(b.certainty === "likely") - Number(a.certainty === "likely") || b.detectedAt.localeCompare(a.detectedAt));
  for (const each of recent) {
    const known = fires.find((fire) => distanceKm(fire, each) < ONE_FIRE_KM);
    if (known === undefined) fires.push({ latitude: each.latitude, longitude: each.longitude, sure: each.certainty === "likely", seenAt: each.detectedAt });
    else if (each.detectedAt > known.seenAt) known.seenAt = each.detectedAt;
  }
  return fires;
}

const HOUR_MS = 3_600_000;

/** The fires seen in the day before a moment, each once, at the last hour it was seen, and how many hours ago that was. */
export function seenInDay(sightings: readonly FireSighting[], at: number): { fire: Burning; hours: number }[] {
  const seen: { fire: Burning; hours: number }[] = [];
  for (let hours = 0; hours < 24; hours++) {
    for (const fire of burningAt(sightings, at - hours * HOUR_MS)) if (!seen.some((each) => distanceKm(each.fire, fire) < ONE_FIRE_KM)) seen.push({ fire, hours });
  }
  return seen;
}
