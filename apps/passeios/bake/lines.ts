import { distance } from "../src/roads.ts";

export type Point = [longitude: number, latitude: number, ...rest: number[]];
export interface Geometry {
  type: string;
  coordinates: never;
}

export const km = (a: Point, b: Point): number => distance({ o: a[0], a: a[1] }, { o: b[0], a: b[1] });
export const lengthOf = (line: readonly Point[]): number => line.reduce((sum, point, i) => sum + (i === 0 ? 0 : km(line[i - 1], point)), 0);

export function linesOf(geometry: Geometry | null): Point[][] {
  if (geometry?.type === "LineString") {
    // SAFETY: GeoJSON says a LineString holds positions.
    return [geometry.coordinates as Point[]];
  }
  if (geometry?.type === "MultiLineString") {
    // SAFETY: GeoJSON says a MultiLineString holds lists of positions.
    return geometry.coordinates as Point[][];
  }
  return [];
}

export function polygonsOf(geometry: Geometry | null): Point[][][] {
  if (geometry?.type === "Polygon") {
    // SAFETY: GeoJSON says a Polygon holds rings of positions.
    return [geometry.coordinates as Point[][]];
  }
  if (geometry?.type === "MultiPolygon") {
    // SAFETY: GeoJSON says a MultiPolygon holds lists of rings.
    return geometry.coordinates as Point[][][];
  }
  return [];
}

/** How far apart two ends may be and still be the same path. */
const GAP_KM = 0.15;

/** Joins lines end to end, because a source cuts one path into pieces, in any order and direction. */
export function join(lines: readonly Point[][]): Point[][] {
  const left = lines.filter((line) => line.length > 1).toSorted((a, b) => lengthOf(b) - lengthOf(a)),
    out: Point[][] = [];
  let path = left.shift();
  while (path !== undefined) {
    const ends = [path[0], path[path.length - 1]];
    let best = { gap: GAP_KM, index: -1, atEnd: false, turned: false };
    left.forEach((line, index) => {
      for (const atEnd of [false, true]) {
        for (const fromLast of [false, true]) {
          const gap = km(ends[Number(atEnd)], fromLast ? line[line.length - 1] : line[0]);
          // Going on from the end, a piece is turned when it is met by its last point; before the start, by its first.
          if (gap < best.gap) best = { gap, index, atEnd, turned: fromLast === atEnd };
        }
      }
    });
    const [piece] = best.index < 0 ? [] : left.splice(best.index, 1);
    if (piece === undefined) {
      out.push(path);
      path = left.shift();
      continue;
    }
    const next = best.turned ? piece.toReversed() : piece;
    path = best.atEnd ? [...path, ...next] : [...next, ...path];
  }
  return out;
}

/** The same line with about `count` points. */
export function thin(line: readonly Point[], count: number): Point[] {
  if (line.length <= count) return [...line];
  const step = lengthOf(line) / (count - 1),
    out = [line[0]];
  let since = 0;
  for (let i = 1; i < line.length; i++) {
    since += km(line[i - 1], line[i]);
    if (since < step && i < line.length - 1) continue;
    out.push(line[i]);
    since = 0;
  }
  return out;
}

/** A line as whole ten-thousandths of a degree: the first point and then steps. */
export function pack(line: readonly Point[]): number[] {
  let x = 0,
    y = 0;
  return line.flatMap(([longitude, latitude]) => {
    const step = [Math.round(longitude * 1e4) - x, Math.round(latitude * 1e4) - y];
    x += step[0];
    y += step[1];
    return step;
  });
}

function inRing(ring: readonly Point[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [x0, y0] = ring[i - 1],
      [x1, y1] = ring[i];
    if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) inside = !inside;
  }
  return inside;
}

/** Answers in which of some areas a point falls. */
export function finder<Area>(areas: readonly { polygons: Point[][][]; area: Area }[]): (x: number, y: number) => Area | undefined {
  const all = areas.flatMap(({ polygons, area }) =>
    polygons.map((rings) => {
      const box = { west: Infinity, east: -Infinity, south: Infinity, north: -Infinity };
      for (const [x, y] of rings[0]) {
        box.west = Math.min(box.west, x);
        box.east = Math.max(box.east, x);
        box.south = Math.min(box.south, y);
        box.north = Math.max(box.north, y);
      }
      return { ...box, rings, area };
    }),
  );
  return (x, y) =>
    all.find(
      ({ west, east, south, north, rings }) => x >= west && x <= east && y >= south && y <= north && inRing(rings[0], x, y) && !rings.slice(1).some((hole) => inRing(hole, x, y)),
    )?.area;
}
