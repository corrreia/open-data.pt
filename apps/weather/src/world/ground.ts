import Delaunator from "delaunator";
import * as THREE from "three";
import { partOf, type Area } from "../areas.ts";
import type { Terrain, Water } from "../terrain/format.ts";
import { Heights, Land, type Point, project, TALLER } from "../terrain/geometry.ts";
import { tileOf } from "../terrain/tiles.ts";

/**
 * The ground of the world: the mainland from its baked heights, the islands raised from the heights
 * of their summits, and enough of Spain for the country not to end in a cliff. The unit is the
 * kilometre, x east, z south, y up, with heights drawn taller than they are.
 */

/** How many times taller an island stands: a few kilometres across, it would be a needle at the mainland's. */
const ISLAND_TALLER = 2.6;
const metresToScene = (metres: number, taller = TALLER): number => (metres / 1000) * taller;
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

/** A surface through points of x, y and metres, keeping the triangles whose middle is on it, and those with every corner higher than `inland`. */
function surface(points: Float32Array, has: (point: Point) => boolean, taller = TALLER, inland = Infinity): THREE.BufferGeometry {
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
    if (has(middle) || Math.min(points[a * 3 + 2] ?? 0, points[b * 3 + 2] ?? 0, points[c * 3 + 2] ?? 0) > inland) kept.push(a, c, b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setIndex(kept);
  geometry.computeVertexNormals();
  return geometry;
}

/** The triangles of the mainland, filed by the square of the photograph each has its middle on. */
function squaresOf(geometry: THREE.BufferGeometry): Square[] {
  const positions = geometry.getAttribute("position");
  const index = geometry.getIndex();
  const filed = new Map<string, { column: number; row: number; corners: number[]; box: THREE.Box3 }>();
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let corner = 0; index !== null && corner < index.count; corner += 3) {
    const corners = [index.getX(corner), index.getX(corner + 1), index.getX(corner + 2)] as const;
    a.fromBufferAttribute(positions, corners[0]);
    b.fromBufferAttribute(positions, corners[1]);
    c.fromBufferAttribute(positions, corners[2]);
    const [column, row] = tileOf((a.x + b.x + c.x) / 3, -(a.z + b.z + c.z) / 3);
    const key = `${column}-${row}`;
    let square = filed.get(key);
    if (square === undefined) filed.set(key, (square = { column, row, corners: [], box: new THREE.Box3() }));
    square.corners.push(...corners);
    square.box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
  }
  return [...filed.values()].map(({ column, row, corners, box }) => {
    const square = new THREE.BufferGeometry();
    for (const name of ["position", "normal", "color"]) square.setAttribute(name, geometry.getAttribute(name));
    square.setIndex(corners);
    square.boundingBox = box;
    square.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return { column, row, geometry: square };
  });
}

/**
 * The outlines' points that are truly on the sea. An island comes in several areas, and where one
 * runs along another there is a border on dry land.
 */
function coastOf(areas: readonly (readonly Point[][])[]): Point[] {
  return areas.flatMap((rings, which) => {
    const others = areas.filter((_, other) => other !== which).flat(2);
    return rings.flat().filter((point) => !others.some((other) => Math.hypot(other[0] - point[0], other[1] - point[1]) < 0.35));
  });
}

/** Part of an island: slopes that climb to the summits and run out at the coast. */
function islandPoints(rings: readonly Point[][], land: Land, coast: readonly Point[]): number[] {
  const summits = SUMMITS.map(([longitude, latitude, metres, reach]) => ({ at: project([longitude, latitude]), metres, reach }));
  const heightAt = (point: Point): number => {
    let toSea = Infinity;
    for (const each of coast) toSea = Math.min(toSea, Math.hypot(each[0] - point[0], each[1] - point[1]));
    // The slopes of neighbouring summits run into one another instead of meeting in a crease.
    let slopes = 60 ** 4;
    for (const summit of summits) slopes += (summit.metres * Math.exp(-((Math.hypot(summit.at[0] - point[0], summit.at[1] - point[1]) / summit.reach) ** 1.5))) ** 4;
    const ravines = 0.86 + 0.14 * Math.sin(point[0] * 2.3 + Math.sin(point[1] * 1.9) * 2) * Math.cos(point[1] * 2.1);
    return slopes ** 0.25 * ravines * Math.min(1, toSea / 1.6) ** 0.7;
  };
  const outline = rings.flat();
  const points: number[] = outline.flatMap((point) => [point[0], point[1], heightAt(point)]);
  const xs = outline.map((point) => point[0]);
  const ys = outline.map((point) => point[1]);
  for (let x = Math.min(...xs); x < Math.max(...xs); x += ISLAND_GRID_KM) {
    for (let y = Math.min(...ys); y < Math.max(...ys); y += ISLAND_GRID_KM) {
      // Off the lattice a little, or the slopes come out combed.
      const point: Point = [x + Math.sin(x * 91 + y * 37) * 0.3, y + Math.cos(x * 53 - y * 71) * 0.3];
      if (land.has(point)) points.push(point[0], point[1], heightAt(point));
    }
  }
  return points;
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

/** A square of the mainland, on the same points as the rest of it. */
export interface Square {
  column: number;
  row: number;
  geometry: THREE.BufferGeometry;
}

interface Piece {
  geometry: THREE.BufferGeometry;
  points: Float32Array;
}

export class Ground {
  readonly mainland: Piece;
  /** The mainland again, cut into the squares its photograph comes in. */
  readonly squares: Square[];
  /** What stands behind the frontier. */
  readonly abroad: THREE.BufferGeometry;
  readonly borders: THREE.BufferGeometry;
  /** The pieces a layer colours. */
  readonly pieces: Piece[];
  readonly box: THREE.Box3;
  readonly #heights = new Heights(3);
  readonly #land: Land;
  readonly #coarse: Float32Array;
  /** The mainland's triangles by the cell of the grid they touch, filed when first asked for. */
  readonly #triangles = new Map<number, number[]>();
  readonly #columns: number;
  readonly #rows: number;
  readonly #islands: { has: (point: Point) => boolean; heights: Heights }[] = [];

  constructor(terrain: Terrain) {
    const rings = ringsOf(terrain);
    this.#land = new Land(rings);
    this.mainland = { points: terrain.points, geometry: surface(terrain.points, (point) => this.#land.has(point)) };
    this.pieces = [this.mainland];
    this.squares = squaresOf(this.mainland.geometry);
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

  /** Adds an archipelago's islands, all in one piece. */
  addIslands(areas: readonly Area[], region: string): Piece {
    const own = areas.filter((area) => partOf(area.code) === region);
    const coast = coastOf(own.map((area) => area.rings));
    const points = new Float32Array(own.flatMap(({ rings, land }) => islandPoints(rings, land, coast)));
    const has = (point: Point): boolean => own.some(({ land }) => land.has(point));
    const heights = new Heights(2);
    for (let index = 0; index < points.length; index += 3) heights.add([points[index] ?? 0, points[index + 1] ?? 0], points[index + 2] ?? 0);
    // Two areas' outlines do not quite meet along their border: what is between them is land too, and high enough to tell from the sea.
    const piece = { points, geometry: surface(points, has, ISLAND_TALLER, 12) };
    this.pieces.push(piece);
    this.#islands.push({ has, heights });
    return piece;
  }

  /**
   * Points strewn over the dry land about a place, thick near it and thinner farther off, each on
   * the very surface that is drawn: x, y, z and a number of its own from nought to one. On the mainland
   * each stands only as often as `keeps` says; on the islands, which have no map to go by, always and
   * with its number negative.
   */
  strew(about: THREE.Vector3, reach: number, most: number, thickness: number, keeps: (x: number, y: number) => number): Float32Array {
    const found = new Float32Array(most * 4);
    const densest = thickness * (most / (0.67 * reach ** 2));
    let count = 0;
    let state = 7;
    const roll = (): number => (state = (state * 16_807) % 2_147_483_647) / 2_147_483_647;
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (const { geometry } of this.pieces) {
      const mapped = geometry === this.mainland.geometry;
      const positions = geometry.getAttribute("position");
      const index = geometry.getIndex();
      if (index === null) continue;
      for (let corner = 0; corner < index.count; corner += 3) {
        a.fromBufferAttribute(positions, index.getX(corner));
        const away = Math.hypot(a.x - about.x, a.z - about.z);
        if (away > reach) continue;
        b.fromBufferAttribute(positions, index.getX(corner + 1));
        c.fromBufferAttribute(positions, index.getX(corner + 2));
        const area = Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) / 2;
        const thick = densest * (1 - away / reach) ** 1.6;
        for (let left = area * thick + roll(); left >= 1; left--) {
          const [u, v] = [Math.sqrt(roll()), roll()];
          const [wa, wb, wc] = [1 - u, u * (1 - v), u * v];
          const [x, z, own] = [a.x * wa + b.x * wb + c.x * wc, a.z * wa + b.z * wb + c.z * wc, roll()];
          if (mapped && roll() >= keeps(x, -z)) continue;
          // Once there are as many as there may be, a new one takes the place of any other, so that none is left out for coming late.
          const place = count < most ? count : Math.floor(roll() * (count + 1));
          count++;
          if (place < most) found.set([x, a.y * wa + b.y * wb + c.y * wc, z, mapped ? own : -own], place * 4);
        }
      }
    }
    return found.slice(0, Math.min(count, most) * 4);
  }

  /** How high the ground is at a point, in the scene's units; nought at sea. */
  at(point: Point): number {
    const column = Math.round((point[0] - this.box.min.x) / COARSE_KM);
    const row = Math.round((point[1] + this.box.max.z) / COARSE_KM);
    if (column < 0 || row < 0 || column >= this.#columns || row >= this.#rows) {
      const island = this.#islands.find(({ has }) => has(point));
      return island === undefined ? 0 : metresToScene(island.heights.at(point, 3, 0.3), ISLAND_TALLER);
    }
    if (!this.#land.has(point)) return 0;
    const cell = row * this.#columns + column;
    const known = this.#coarse[cell] ?? -1;
    if (known >= 0) return known;
    const height = metresToScene(this.#heights.at(point, 3, 0.3));
    this.#coarse[cell] = height;
    return height;
  }

  /** How high the very surface that is drawn is at a point of the mainland: `at` rounds to the nearest of its coarse grid. */
  surfaceAt([x, y]: Point): number {
    const { geometry } = this.mainland;
    const positions = geometry.getAttribute("position");
    const index = geometry.getIndex();
    if (index === null) return 0;
    const cellOf = (km: number): number => Math.floor(km / COARSE_KM);
    if (this.#triangles.size === 0) {
      for (let corner = 0; corner < index.count; corner += 3) {
        const corners = [index.getX(corner), index.getX(corner + 1), index.getX(corner + 2)];
        const [xs, zs] = [corners.map((each) => cellOf(positions.getX(each))), corners.map((each) => cellOf(positions.getZ(each)))];
        for (let column = Math.min(...xs); column <= Math.max(...xs); column++) {
          for (let row = Math.min(...zs); row <= Math.max(...zs); row++) {
            const key = column * 4096 + row;
            const filed = this.#triangles.get(key);
            if (filed === undefined) this.#triangles.set(key, [corner]);
            else filed.push(corner);
          }
        }
      }
    }
    for (const corner of this.#triangles.get(cellOf(x) * 4096 + cellOf(-y)) ?? []) {
      const [a, b, c] = [index.getX(corner), index.getX(corner + 1), index.getX(corner + 2)];
      const [ax, az, bx, bz, cx, cz] = [positions.getX(a), positions.getZ(a), positions.getX(b), positions.getZ(b), positions.getX(c), positions.getZ(c)];
      const whole = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      const first = ((bz - cz) * (x - cx) + (cx - bx) * (-y - cz)) / whole;
      const second = ((cz - az) * (x - cx) + (ax - cx) * (-y - cz)) / whole;
      if (first < 0 || second < 0 || first + second > 1) continue;
      return positions.getY(a) * first + positions.getY(b) * second + positions.getY(c) * (1 - first - second);
    }
    return this.at([x, y]);
  }

  /** Whether a point is on dry land that is drawn. */
  dry = (point: Point): boolean => this.#land.has(point) || this.#islands.some(({ has }) => has(point));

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
