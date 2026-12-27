import baked from "./places.json" with { type: "json" };
import { nameIn } from "../worker/language.ts";
import { LANGUAGE } from "./language.ts";
import { project } from "./terrain/geometry.ts";
import { regionOf } from "./regions.ts";

/** A municipality: where the reader is. IPMA forecasts for fewer places than there are, so each borrows from what is nearest. */
export interface Place {
  /** Its code in the Carta Administrativa, which IPMA's municipal products also use. */
  code: string;
  /** Its name in an address. */
  slug: string;
  name: string;
  /** Its name in Portuguese, as IPMA writes it. */
  official: string;
  /** Its district, or its island. */
  district: string;
  /** The area IPMA warns it under. */
  area: string;
  longitude: number;
  latitude: number;
}

export const PLACES: readonly Place[] = baked.map((place) => ({ ...place, name: nameIn(LANGUAGE, place), official: place.name }));

const LISBON = PLACES.find((place) => place.slug === "lisboa");
if (LISBON === undefined) throw new Error("the list of places has no Lisbon");
/** Where the site opens until it is told where the reader is. */
export const FIRST_PLACE: Place = LISBON;

interface Located {
  longitude: number;
  latitude: number;
}

/** Kilometres between two places. The plane is drawn for the mainland; on the islands the error is under a tenth. */
export function distanceKm(a: Located, b: Located): number {
  const from = project([a.longitude, a.latitude]);
  const to = project([b.longitude, b.latitude]);
  return Math.hypot(from[0] - to[0], from[1] - to[1]);
}

/** What lies nearest to a place, and how far, never across the sea to another part of the country. */
export function nearest<Item extends Located>(place: Located, items: readonly Item[]): { item: Item; km: number } | undefined {
  let best: { item: Item; km: number } | undefined;
  for (const item of items) {
    if (regionOf(item.longitude) !== regionOf(place.longitude)) continue;
    const km = distanceKm(place, item);
    if (best === undefined || km < best.km) best = { item, km };
  }
  return best;
}

/** Text as it is compared in a search: no accents, no capitals. */
export const plain = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
