import { shared } from "./lib/data.ts";
import { Land, type Point, project } from "./terrain/geometry.ts";

/** The outlines of IPMA's warning areas, baked by bake.ts: the country in twenty-five pieces, islands and all. */

/** An area's outer rings, longitude and latitude. */
type Outlines = Record<string, [longitude: number, latitude: number][][]>;

export interface Area {
  code: string;
  rings: Point[][];
  /** Whether a point of the plane lies in the area. */
  land: Land;
}

export const readAreas = shared(async (): Promise<Area[]> => {
  const answer = await fetch("/areas.json");
  if (!answer.ok) throw new Error(`os contornos responderam ${answer.status}`);
  // SAFETY: areas.json is written by bake.ts in this shape and ships beside this script.
  const outlines = (await answer.json()) as Outlines;
  return Object.entries(outlines).map(([code, outline]) => {
    const rings = outline.map((ring) => ring.map((position) => project(position)));
    return { code, rings, land: new Land(rings) };
  });
});

/** The areas of each archipelago; the rest are the mainland's. */
const ISLANDS = new Map([
  ["AOC", "Açores"],
  ["ACE", "Açores"],
  ["AOR", "Açores"],
  ["MCN", "Madeira"],
  ["MCS", "Madeira"],
  ["MRM", "Madeira"],
  ["MPS", "Madeira"],
]);

export const partOf = (code: string): string => ISLANDS.get(code) ?? "Continente";
