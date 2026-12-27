/**
 * How the photograph of the ground is cut up. Under `public/ground/` there is a photograph and a
 * picture of masks for the whole mainland (`whole.webp`, `whole-masks.webp`) and for each square of
 * it (`<column>-<row>.webp`, `<column>-<row>-masks.webp`), which shows a kilometre more all round
 * than the ground it is laid on. The masks are three squares side by side: what stands on the
 * ground; the roads; and in the third, itself in four, the woods, the fine relief, the busiest roads and a quarter left over.
 */

import type { Point } from "./geometry.ts";

/** The west and north edges of the first tile, in the plane's kilometres. */
export const WEST = -158;
export const NORTH = 292;
export const TILE_KM = 24;
/** What a tile's picture shows past its own ground on every side. */
export const MARGIN_KM = 1;
export const COLUMNS = 13;
export const ROWS = 25;
/** The ground `whole.webp` shows. */
export const WHOLE = { west: WEST, north: NORTH, width: COLUMNS * TILE_KM, height: ROWS * TILE_KM };

/** In the first mask: water is black, bare land the middle, and where every spot is built on white. */
export const LAND_LEVEL = 0.4;
/** In the second: the distance from a road's edge, from this far inside it (white) to this far outside (black). */
export const ROAD_KM = { inside: 0.1, outside: 0.3 };

export const tileOf = (x: number, y: number): [column: number, row: number] => [Math.floor((x - WEST) / TILE_KM), Math.floor((NORTH - y) / TILE_KM)];

/** `roads.bin` is unsigned 16-bit pairs, steps east and south of the north-west corner, one line of busy road after another. */
export interface TrafficManifest {
  stepKm: number;
  /** How many points each line has. */
  lines: number[];
}

export function decodeTraffic(manifest: TrafficManifest, bytes: ArrayBuffer): Point[][] {
  const stored = new Uint16Array(bytes);
  let offset = 0;
  return manifest.lines.map((length) =>
    Array.from({ length }, (): Point => {
      const point: Point = [WHOLE.west + (stored[offset] ?? 0) * manifest.stepKm, WHOLE.north - (stored[offset + 1] ?? 0) * manifest.stepKm];
      offset += 2;
      return point;
    }),
  );
}
