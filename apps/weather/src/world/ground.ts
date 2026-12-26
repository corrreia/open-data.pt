import Delaunator from "delaunator";
import * as THREE from "three";
import { partOf, type Area } from "../areas.ts";
import type { Terrain, Water } from "../terrain/format.ts";
import { Heights, Land, type Point, project } from "../terrain/geometry.ts";

/**
 * The ground of the world: the mainland from its baked heights, the islands raised from the heights
 * of their summits, and enough of Spain for the country not to end in a cliff. The unit is the
 * kilometre, x east, z south, y up, with heights drawn taller than they are.
 */

/** How many times taller the ground stands. An island is a few kilometres across and would be a needle at the mainland's. */
const TALLER = { mainland: 7, island: 2.6 };
const metresToScene = (metres: number, taller = TALLER.mainland): number => (metres / 1000) * taller;
/** The spacing of the coarse grid of ground heights. */
const COARSE_KM = 2;
const ISLAND_GRID_KM = 0.8;

/** Where the islands' summits are and how high: open-data.pt has no heights for the islands, so they are shaped from these. */
const SUMMITS: readonly (readonly [longitude: number, latitude: number, metres: number, reachKm: number])[] = [
  [-28.399, 38.468, 2351, 7.5],
  [-28.2, 38.46, 1000, 8],
  [-28.05, 38.45, 900, 6],
  [-28.714, 38.577, 1043, 8],
  [-28.08, 38.655, 1053, 5],
  [-27.95, 38.6, 850, 5],
  [-28.2, 38.72, 800, 4],
  [-28.03, 39.02, 405, 4],
  [-28.0, 39.05, 380, 4],
  [-27.32, 38.73, 1021, 6],
  [-27.21, 38.74, 780, 7],
  [-27.1, 38.75, 540, 4],
  [-25.21, 37.81, 1105, 8],
  [-25.45, 37.77, 940, 7],
  [-25.78, 37.86, 850, 6],
  [-25.6, 37.79, 480, 6],
  [-25.09, 36.98, 587, 3.5],
  [-25.15, 36.98, 260, 4],
  [-31.21, 39.46, 914, 5],
  [-31.11, 39.7, 718, 2.2],
  [-16.94, 32.76, 1862, 6],
  [-16.93, 32.74, 1818, 6],
  [-17.09, 32.77, 1500, 7],
  [-16.85, 32.74, 1400, 5],
  [-17.2, 32.82, 950, 4],
  [-16.33, 33.09, 517, 2],
  [-16.38, 33.05, 280, 2.5],
  [-16.5, 32.55, 440, 2],
];

/** The rest of the peninsula, roughly, to stand behind the frontier. */
const IBERIA: Point[] = (
  [
    [-8.87, 41.87],
    [-8.9, 42.6],
    [-9.27, 42.9],
    [-8.3, 43.7],
    [-7.0, 43.72],
    [-5.8, 43.66],
    [-3.8, 43.49],
    [-1.8, 43.37],
    [3.2, 42.4],
    [0.7, 40.7],
    [-0.3, 39.4],
    [0.2, 38.75],
    [-0.7, 37.7],
    [-2.1, 36.75],
    [-4.4, 36.7],
    [-5.6, 36.02],
    [-6.35, 36.75],
    [-6.9, 37.15],
    [-7.4, 37.17],
    // From here back to the Minho the line runs inside Portugal, which is taken out of it.
    [-8, 37.6],
    [-8, 41.6],
    [-8.5, 41.8],
  ] as const
).map((position) => project(position));

function ringsOf(terrain: Terrain): Point[][] {
  const rings: Point[][] = [];
  let offset = 0;
  for (const length of terrain.manifest.rings) {
    const ring: Point[] = [];
    for (let index = offset; index < offset + length; index++) ring.push([terrain.points[index * 3] ?? 0, terrain.points[index * 3 + 1] ?? 0]);
    rings.push(ring);
    offset += length;
  }
  return rings;
}

/** A surface through points of x, y and metres, keeping the triangles whose middle is on it. */
function surface(points: Float32Array, has: (point: Point) => boolean, taller = TALLER.mainland): THREE.BufferGeometry {
  const count = points.length / 3;
  const flat = new Float64Array(count * 2);
  const positions = new Float32Array(count * 3);
  for (let index = 0; index < count; index++) {
    const x = points[index * 3] ?? 0;
    const y = points[index * 3 + 1] ?? 0;
    flat.set([x, y], index * 2);
    // A hand above the water, so that the shore never flickers with it.
    positions.set([x, metresToScene(points[index * 3 + 2] ?? 0, taller) + 0.02, -y], index * 3);
  }
  const { triangles } = new Delaunator(flat);
  const kept: number[] = [];
  for (let index = 0; index < triangles.length; index += 3) {
    const a = triangles[index] ?? 0;
    const b = triangles[index + 1] ?? 0;
    const c = triangles[index + 2] ?? 0;
    const middle: Point = [((flat[a * 2] ?? 0) + (flat[b * 2] ?? 0) + (flat[c * 2] ?? 0)) / 3, ((flat[a * 2 + 1] ?? 0) + (flat[b * 2 + 1] ?? 0) + (flat[c * 2 + 1] ?? 0)) / 3];
    // Delaunator winds its triangles the other way up once north becomes -z.
    if (has(middle)) kept.push(a, c, b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setIndex(kept);
  geometry.computeVertexNormals();
  return geometry;
}

/** An island: its outline at the sea, and inside it slopes that climb to its summits and run out at its shore. */
function islandPoints(rings: readonly Point[][]): Float32Array {
  const points: number[] = rings.flatMap((ring) => ring.flatMap((point) => [point[0], point[1], 0]));
  const land = new Land(rings);
  const shore = rings.flat();
  const xs = shore.map((point) => point[0]);
  const ys = shore.map((point) => point[1]);
  const summits = SUMMITS.map(([longitude, latitude, metres, reach]) => ({ at: project([longitude, latitude]), metres, reach })).filter(({ at }) => land.has(at));
  for (let x = Math.min(...xs); x < Math.max(...xs); x += ISLAND_GRID_KM) {
    for (let y = Math.min(...ys); y < Math.max(...ys); y += ISLAND_GRID_KM) {
      // Off the lattice a little, or the slopes come out combed.
      const point: Point = [x + Math.sin(x * 91 + y * 37) * 0.3, y + Math.cos(x * 53 - y * 71) * 0.3];
      if (!land.has(point)) continue;
      const toShore = Math.min(...shore.map((each) => Math.hypot(each[0] - point[0], each[1] - point[1])));
      // The slopes of neighbouring summits run into one another instead of meeting in a crease.
      let slopes = 60 ** 4;
      for (const summit of summits) slopes += (summit.metres * Math.exp(-((Math.hypot(summit.at[0] - point[0], summit.at[1] - point[1]) / summit.reach) ** 1.5))) ** 4;
      const metres = slopes ** 0.25;
      const ravines = 0.86 + 0.14 * Math.sin(point[0] * 2.3 + Math.sin(point[1] * 1.9) * 2) * Math.cos(point[1] * 2.1);
      points.push(point[0], point[1], metres * ravines * Math.min(1, toShore / 1.6) ** 0.7);
    }
  }
  return new Float32Array(points);
}

/** Lines laid a little above the ground they cross. */
function draped(runs: Float32Array, lengths: readonly number[], lift: number): THREE.BufferGeometry {
  const positions: number[] = [];
  let offset = 0;
  for (const length of lengths) {
    for (let index = offset; index < offset + length - 1; index++) {
      for (const vertex of [index, index + 1]) positions.push(runs[vertex * 3] ?? 0, metresToScene(runs[vertex * 3 + 2] ?? 0) + lift, -(runs[vertex * 3 + 1] ?? 0));
    }
    offset += length;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

interface Piece {
  geometry: THREE.BufferGeometry;
  points: Float32Array;
}

export class Ground {
  readonly mainland: Piece;
  /** What stands behind the frontier. */
  readonly abroad: THREE.BufferGeometry;
  readonly borders: THREE.BufferGeometry;
  /** The pieces a layer colours. */
  readonly pieces: Piece[];
  readonly box: THREE.Box3;
  readonly #heights = new Heights(3);
  readonly #land: Land;
  readonly #coarse: Float32Array;
  readonly #columns: number;
  readonly #rows: number;
  readonly #islands: { land: Land; heights: Heights }[] = [];

  constructor(terrain: Terrain) {
    const rings = ringsOf(terrain);
    this.#land = new Land(rings);
    this.mainland = { points: terrain.points, geometry: surface(terrain.points, (point) => this.#land.has(point)) };
    this.pieces = [this.mainland];
    this.borders = draped(terrain.borders, terrain.manifest.borders, 0.25);
    for (let index = 0; index < terrain.points.length; index += 3) this.#heights.add([terrain.points[index] ?? 0, terrain.points[index + 1] ?? 0], terrain.points[index + 2] ?? 0);
    this.mainland.geometry.computeBoundingBox();
    this.box = this.mainland.geometry.boundingBox ?? new THREE.Box3();
    this.#columns = Math.ceil((this.box.max.x - this.box.min.x) / COARSE_KM) + 1;
    this.#rows = Math.ceil((this.box.max.z - this.box.min.z) / COARSE_KM) + 1;
    this.#coarse = new Float32Array(this.#columns * this.#rows).fill(-1);
    this.abroad = this.#spain(rings[0] ?? [], terrain.points);
  }

  /** Flat to rolling country that starts at the frontier's own heights and settles into the plateau. */
  #spain(ring: readonly Point[], heights: Float32Array): THREE.BufferGeometry {
    const iberia = new Land([IBERIA]);
    const points: number[] = [];
    const frontier: [x: number, y: number, metres: number][] = [];
    ring.forEach((point, index) => {
      const metres = heights[index * 3 + 2] ?? 0;
      points.push(point[0], point[1], metres);
      if (index % 12 === 0 && metres > 15) frontier.push([point[0], point[1], metres]);
    });
    for (const [x, y] of IBERIA.slice(0, 18)) points.push(x, y, 0);
    for (let x = -100; x < 780; x += x < 230 ? 7 : 40) {
      for (let y = -400; y < 460; y += x < 230 ? 7 : 40) {
        const point: Point = [x + Math.sin(x * 9.1 + y * 3.7) * 2.5, y + Math.cos(x * 5.3 - y * 7.1) * 2.5];
        if (!iberia.has(point) || this.#land.has(point)) continue;
        let nearest = Infinity;
        let sum = 0;
        let weight = 0;
        for (const [fx, fy, metres] of frontier) {
          const away = Math.hypot(fx - point[0], fy - point[1]);
          nearest = Math.min(nearest, away);
          const share = 1 / (away * away + 4);
          sum += metres * share;
          weight += share;
        }
        const plateau = 560 + 240 * Math.sin(point[0] * 0.031 + 1) * Math.cos(point[1] * 0.037) + 120 * Math.sin(point[0] * 0.21) * Math.cos(point[1] * 0.17);
        const inland = Math.min(1, nearest / 90);
        points.push(point[0], point[1], (weight === 0 ? 0 : sum / weight) * (1 - inland) + plateau * inland);
      }
    }
    return surface(new Float32Array(points), (point) => iberia.has(point) && !this.#land.has(point));
  }

  /** Adds an archipelago's islands and answers with their pieces. */
  addIslands(areas: readonly Area[], region: string): Piece[] {
    return areas
      .filter((area) => partOf(area.code) === region)
      .map(({ rings, land }) => {
        const points = islandPoints(rings);
        const heights = new Heights(2);
        for (let index = 0; index < points.length; index += 3) heights.add([points[index] ?? 0, points[index + 1] ?? 0], points[index + 2] ?? 0);
        const piece = { points, geometry: surface(points, (point) => land.has(point), TALLER.island) };
        this.pieces.push(piece);
        this.#islands.push({ land, heights });
        return piece;
      });
  }

  /** How high the ground is at a point, in the scene's units; nought at sea. */
  at(point: Point): number {
    const column = Math.round((point[0] - this.box.min.x) / COARSE_KM);
    const row = Math.round((point[1] + this.box.max.z) / COARSE_KM);
    if (column < 0 || row < 0 || column >= this.#columns || row >= this.#rows) {
      const island = this.#islands.find(({ land }) => land.has(point));
      return island === undefined ? 0 : metresToScene(island.heights.at(point, 3, 0.3), TALLER.island);
    }
    if (!this.#land.has(point)) return 0;
    const cell = row * this.#columns + column;
    const known = this.#coarse[cell] ?? -1;
    if (known >= 0) return known;
    const height = metresToScene(this.#heights.at(point, 3, 0.3));
    this.#coarse[cell] = height;
    return height;
  }

  /** Whether a point is on dry land that is drawn. */
  dry = (point: Point): boolean => this.#land.has(point) || this.#islands.some(({ land }) => land.has(point));

  rivers(water: Water): THREE.BufferGeometry {
    const lines: number[] = [];
    for (const river of water.rivers) {
      for (let index = 0; index < river.length - 1; index++) {
        for (const vertex of [river[index], river[index + 1]]) if (vertex !== undefined) lines.push(vertex[0], this.at(vertex) + 0.16, -vertex[1]);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
    return geometry;
  }
}
