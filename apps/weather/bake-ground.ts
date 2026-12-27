/**
 * Bakes the ground as it is seen from above, from the map service of the Direção-Geral do Território
 * (https://ogcapi.dgterritorio.gov.pt, CC BY 4.0): `pnpm --filter @open-data-pt/weather bake ground`.
 *
 * The photograph is the Sentinel-2 mosaic of one month, the woods, the water and what is built come
 * from the land-cover map (COSc), and the fine slopes from the shading of the relief map. open-data.pt
 * does not carry these, which are pictures; the roads it does. The service answers a few requests a
 * minute and then refuses for minutes, so this asks slowly and keeps every answer in a cache; a first
 * run takes about an hour.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import sharp from "sharp";
import { Heights, type Point, type Position, project, simplify, unproject } from "./src/terrain/geometry.ts";
import { COLUMNS, LAND_LEVEL, MARGIN_KM, NORTH, ROAD_KM, ROWS, TILE_KM, type TrafficManifest, WEST, WHOLE } from "./src/terrain/tiles.ts";

const SERVICE = "https://ogcapi.dgterritorio.gov.pt/collections";
const CACHE = process.env["BAKE_CACHE"] ?? join(tmpdir(), "open-data-pt-ground");
const GRID = "http://www.opengis.net/def/crs/EPSG/0/3763";
/** What the pictures are asked for in: metres of PT-TM06, west, south, east and north. */
const [TM_WEST, TM_NORTH, TM_WIDTH, TM_HEIGHT] = [-120_000, 278_000, 285_000, 579_000];
/** Between one request and the next, and after a refusal. */
const PACE_MS = 12_000;
const REFUSED_MS = 120_000;

/** Pixels a side of a tile's photograph has, and one of each of its masks. */
const TILE_PIXELS = 1024;
const MASK_PIXELS = 512;
/** Pixels a kilometre has in the pictures of the whole. */
const WHOLE_PIXELS_PER_KM = { photo: 5, mask: 3.4 };
/** What one step of a stored road's place is worth. */
const STEP_KM = 0.01;

/** PT-TM06, the national grid: the ellipsoid (GRS80) and where its origin is. */
const TM = { a: 6_378_137, e2: 0.006_694_380_022_9, latitude: 39.668_258_333_333_33, longitude: -8.133_108_333_333_334 };
const RADIANS = Math.PI / 180;

/** Metres along the meridian from the equator. */
function meridian(latitude: number): number {
  const { a, e2 } = TM;
  return (
    a *
    ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * latitude -
      ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * latitude) +
      ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * latitude) -
      ((35 * e2 ** 3) / 3072) * Math.sin(6 * latitude))
  );
}

/** Metres east and north on the national grid: the transverse Mercator's usual series. */
function nationalGrid([longitude, latitude]: Position): Point {
  const phi = latitude * RADIANS;
  const second = TM.e2 / (1 - TM.e2);
  const n = TM.a / Math.sqrt(1 - TM.e2 * Math.sin(phi) ** 2);
  const t = Math.tan(phi) ** 2;
  const c = second * Math.cos(phi) ** 2;
  const a = (longitude - TM.longitude) * RADIANS * Math.cos(phi);
  return [
    n * (a + ((1 - t + c) * a ** 3) / 6 + ((5 - 18 * t + t ** 2 + 72 * c - 58 * second) * a ** 5) / 120),
    meridian(phi) - meridian(TM.latitude * RADIANS) + n * Math.tan(phi) * (a ** 2 / 2 + ((5 - t + 9 * c + 4 * c ** 2) * a ** 4) / 24),
  ];
}

/** The plane's kilometres of a point of the national grid, near enough: both are flat over a few hundred metres, so it is found by steps. */
function planeOf(target: Point): Point {
  let guess: Point = [target[0] / 1000 + (TM.longitude + 7.85) * 85.8, target[1] / 1000 + 13.1];
  for (let step = 0; step < 4; step++) {
    const [east, north] = nationalGrid(unproject(guess));
    guess = [guess[0] + (target[0] - east) / 1000, guess[1] + (target[1] - north) / 1000];
  }
  return guess;
}

let lastAsked = 0;

/** A file of the service's, asked for once and kept. */
async function keep(name: string, path: string): Promise<Buffer> {
  mkdirSync(CACHE, { recursive: true });
  const file = join(CACHE, name);
  if (existsSync(file)) return readFileSync(file);
  for (let wait = REFUSED_MS; ; wait = Math.min(900_000, wait * 2)) {
    await pause(Math.max(0, lastAsked + PACE_MS - Date.now()));
    const answer = await fetch(`${SERVICE}/${path}`);
    lastAsked = Date.now();
    if (answer.ok) {
      const bytes = Buffer.from(await answer.arrayBuffer());
      writeFileSync(file, bytes);
      console.log(`${name}: ${bytes.length} bytes`);
      return bytes;
    }
    if (answer.status !== 429 && answer.status < 500) throw new Error(`${path}: ${answer.status} ${await answer.text()}`);
    console.log(`${name}: ${answer.status}, waiting ${wait / 1000} s`);
    await pause(wait);
  }
}

/** A picture of the whole mainland on the national grid. */
class Mosaic {
  readonly width: number;
  readonly height: number;
  readonly bands: number;
  readonly data: Uint8Array;
  readonly #metres: number;

  constructor(metres: number, bands: number) {
    this.#metres = metres;
    this.width = TM_WIDTH / metres;
    this.height = TM_HEIGHT / metres;
    this.bands = bands;
    this.data = new Uint8Array(this.width * this.height * bands);
  }

  /** The value at a point of the national grid, blended from the four pixels about it. */
  at(point: Point, band: number): number {
    const x = (point[0] - TM_WEST) / this.#metres - 0.5;
    const y = (TM_NORTH - point[1]) / this.#metres - 0.5;
    const [column, row] = [Math.floor(x), Math.floor(y)];
    if (column < 0 || row < 0 || column >= this.width - 1 || row >= this.height - 1) return 0;
    const [across, down] = [x - column, y - row];
    const at = (row * this.width + column) * this.bands + band;
    const below = at + this.width * this.bands;
    const top = (this.data[at] ?? 0) * (1 - across) + (this.data[at + this.bands] ?? 0) * across;
    const bottom = (this.data[below] ?? 0) * (1 - across) + (this.data[below + this.bands] ?? 0) * across;
    return top * (1 - down) + bottom * down;
  }
}

/** Asks for the mainland in so many pieces, and hands the pixels of each to be written where they go. */
async function pieces(
  collection: string,
  tag: string,
  [columns, rows]: readonly [number, number],
  metres: number,
  write: (pixels: Buffer, width: number, height: number, left: number, top: number) => void,
): Promise<void> {
  const [wide, tall] = [TM_WIDTH / columns, TM_HEIGHT / rows];
  const [width, height] = [wide / metres, tall / metres];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const box = [TM_WEST + column * wide, TM_NORTH - (row + 1) * tall, TM_WEST + (column + 1) * wide, TM_NORTH - row * tall].join(",");
      const picture = await keep(`${tag}-${row}-${column}.png`, `${collection}/map?f=png&bbox=${box}&bbox-crs=${GRID}&crs=${GRID}&width=${width}&height=${height}`);
      write(await sharp(picture).ensureAlpha().raw().toBuffer(), width, height, column * width, row * height);
    }
  }
}

/** The month whose mosaic is used: green in the north, with the south not yet all straw, and hardly a cloud in it. */
const PHOTOGRAPH = "IPSentinel2PT-mai-2025-RGB";

async function photograph(): Promise<Mosaic> {
  const mosaic = new Mosaic(25, 3);
  await pieces(PHOTOGRAPH, "s2f", [6, 12], 25, (pixels, width, height, left, top) => {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const from = (y * width + x) * 4;
        mosaic.data.set(pixels.subarray(from, from + 3), ((top + y) * mosaic.width + left + x) * 3);
      }
    }
  });
  return mosaic;
}

/** The colours the land-cover map is drawn in, for the classes that are drawn here. */
const BUILT = "227,26,28";
const WATER = "54,46,204";
const WOODS = new Set(["18,195,9", "12,128,6", "23,78,17", "30,99,111", "43,241,0"]);

/** Three shares of each fifty-metre square: built on, under water and wooded. */
async function cover(): Promise<Mosaic> {
  const mosaic = new Mosaic(50, 3);
  await pieces("COSc2025", "cos", [6, 12], 25, (pixels, width, height, left, top) => {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const from = (y * width + x) * 4;
        const colour = `${pixels[from]},${pixels[from + 1]},${pixels[from + 2]}`;
        const band = colour === BUILT ? 0 : colour === WATER ? 1 : WOODS.has(colour) ? 2 : -1;
        if (band < 0) continue;
        const at = (((top + y) >> 1) * mosaic.width + ((left + x) >> 1)) * 3 + band;
        mosaic.data[at] = Math.min(255, (mosaic.data[at] ?? 0) + 64);
      }
    }
  });
  return mosaic;
}

/** The relief map: which band of height each spot is in, counted from the sea up, and how it is lit from the north-west, with level ground in the middle. */
interface Relief {
  bands: Mosaic;
  shade: Mosaic;
}

/** The colours the bands are tinted in, as hues in twenty-fourths of a sixth of a turn, and the metres each starts at: read off the map against heights that are known. */
const BANDS: readonly (readonly [hue: number, metres: number])[] = [
  [40, 0],
  [34, 50],
  [29, 100],
  [24, 200],
  [16, 400],
  [8, 600],
  [0, 1000],
];
const NO_BAND = 255;

/** The band of a colour, and how bright it is. A colour too grey to have a hue is in none. */
function bandOf(red: number, green: number, blue: number): [band: number, value: number] {
  const value = Math.max(red, green, blue);
  const spread = value - Math.min(red, green, blue);
  if (spread < 24) return [NO_BAND, value];
  const hue = 24 * (value === red ? (green - blue) / spread : value === green ? 2 + (blue - red) / spread : 4 + (red - green) / spread);
  const band = BANDS.findIndex(([own]) => Math.abs(own - hue) < 2.6);
  return [band < 0 ? NO_BAND : band, value];
}

async function readRelief(): Promise<Relief> {
  const [bands, shade] = [new Mosaic(100, 1), new Mosaic(100, 1)];
  bands.data.fill(NO_BAND);
  await pieces("Hipsometria", "hips", [3, 6], 100, (pixels, width, height, left, top) => {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const from = (y * width + x) * 4;
        if ((pixels[from + 3] ?? 0) < 128) continue;
        const at = (top + y) * bands.width + left + x;
        [bands.data[at], shade.data[at]] = bandOf(pixels[from] ?? 0, pixels[from + 1] ?? 0, pixels[from + 2] ?? 0);
      }
    }
  });
  // Each band's own colour is as bright as its level ground, which is the commonest there is.
  const counts = BANDS.map(() => new Uint32Array(256));
  bands.data.forEach((band, at) => {
    const own = counts[band];
    const value = shade.data[at] ?? 0;
    if (own !== undefined) own[value] = (own[value] ?? 0) + 1;
  });
  const level = counts.map((own) => own.indexOf(Math.max(...own)));
  bands.data.forEach((band, at) => {
    const own = level[band] ?? 0;
    shade.data[at] = own === 0 ? 128 : Math.max(0, Math.min(255, Math.round(((shade.data[at] ?? 0) / own) * 128)));
  });
  return { bands, shade };
}

/** The side of a square of the height field, in metres and in the relief map's pixels, and how many times it is smoothed. */
/** Water lower than this is the sea's. */
const LOW_METRES = 25;
const FIELD = { metres: 200, pixels: 2, rounds: 240 };

/**
 * The height of the mainland every two hundred metres. The relief map says between which two heights
 * a spot is, and so exactly how high it is where one band meets the next; the measured heights say
 * the rest, and what lies between is drawn like a skin stretched over them all.
 */
export async function heightField(measured: Heights, known: readonly (readonly [Point, number])[]): Promise<(at: Point) => number> {
  const { bands } = await readRelief();
  const covered = await cover();
  const [width, height] = [TM_WIDTH / FIELD.metres, Math.floor(TM_HEIGHT / FIELD.metres)];
  const field = new Float32Array(width * height);
  const band = new Uint8Array(width * height).fill(NO_BAND);
  const held = new Uint8Array(width * height);
  const start = (which: number): number => BANDS[which]?.[1] ?? 2000;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) band[y * width + x] = bands.data[y * FIELD.pixels * bands.width + x * FIELD.pixels] ?? NO_BAND;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const at = y * width + x;
      const own = band[at] ?? NO_BAND;
      if (own === NO_BAND) continue;
      const above = [at + 1, at - 1, at + width, at - width].some((next) => band[next] === own + 1);
      if (above) {
        field[at] = start(own + 1);
        held[at] = 1;
      } else field[at] = Math.max(start(own), Math.min(start(own + 1), measured.at(planeOf([TM_WEST + (x + 0.5) * FIELD.metres, TM_NORTH - (y + 0.5) * FIELD.metres]), 5, 0.4)));
    }
  }
  const cellOf = (point: Point): number => {
    const [east, north] = nationalGrid(unproject(point));
    return Math.floor((TM_NORTH - north) / FIELD.metres) * width + Math.floor((east - TM_WEST) / FIELD.metres);
  };
  for (const [point, metres] of known) {
    const at = cellOf(point);
    const own = band[at] ?? NO_BAND;
    // One that is in the wrong band is a mistake in the measurement or in where it was made.
    if (own === NO_BAND || metres < start(own) - 15 || metres > start(own + 1) + 15) continue;
    field[at] = metres;
    held[at] = 1;
  }
  for (let round = 0; round < FIELD.rounds; round++) {
    for (let at = width; at < field.length - width; at++) {
      const own = band[at] ?? NO_BAND;
      if (held[at] === 1 || own === NO_BAND) continue;
      let [sum, count] = [0, 0];
      for (const next of [at + 1, at - 1, at + width, at - width]) {
        if (band[next] === NO_BAND) continue;
        sum += field[next] ?? 0;
        count++;
      }
      if (count > 0) field[at] = Math.max(start(own), Math.min(start(own + 1), sum / count));
    }
  }
  return (point) => {
    // An estuary is inside the outline of the land, and as low as the sea.
    if (measured.at(point, 3, 0.4) < LOW_METRES && covered.at(nationalGrid(unproject(point)), 1) > 128) return 0;
    // The mean of what a point of the mesh stands for, which is about a kilometre across.
    const at = cellOf(point);
    let [sum, count] = [0, 0];
    for (let y = -1; y <= 1; y++) {
      for (let x = -1; x <= 1; x++) {
        const cell = at + y * width + x;
        if ((band[cell] ?? NO_BAND) === NO_BAND) continue;
        sum += field[cell] ?? 0;
        count++;
      }
    }
    return count === 0 ? measured.at(point, 5, 0.4) : sum / count;
  };
}

interface Road {
  /** The strip the road and its verges take up: its outline, then those of the fields a loop of it goes round. */
  outlines: Point[][];
  busy: boolean;
}

interface Stretch {
  tipologia: string;
  geometry: { type: string; coordinates: never } | null;
}

const BUSY = new Set(["Auto-estrada", "Itinerário Principal (IP)", "Itinerário Complementar (IC)"]);
const DRAWN = new Set([...BUSY, "Estrada Nacional", "Estrada Regional"]);

/** The national road network, from open-data.pt, where each stretch is the strip of land it runs in. */
async function readRoads(): Promise<Road[]> {
  mkdirSync(CACHE, { recursive: true });
  const file = join(CACHE, "roads.json");
  if (!existsSync(file)) {
    const answer = await fetch("https://open-data.pt/api/products/dgt-srup-rede-rodoviaria/records/all");
    if (!answer.ok) throw new Error(`the road network answered ${answer.status}`);
    writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
  }
  // SAFETY: open-data.pt's record-list shape, of which these are the fields read.
  const { data } = JSON.parse(readFileSync(file, "utf8")) as { data: Stretch[] };
  return data.flatMap(({ tipologia, geometry }) => {
    if (geometry === null || !DRAWN.has(tipologia)) return [];
    // SAFETY: GeoJSON says a Polygon holds rings of positions and a MultiPolygon holds lists of them.
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates as Position[][]] : (geometry.coordinates as Position[][][]);
    return polygons.map((rings) => ({ outlines: rings.map((ring) => simplify(ring.map(project), 0.004)), busy: BUSY.has(tipologia) }));
  });
}

/** Ground of the plane and the pixels it is drawn in. */
interface Frame {
  west: number;
  north: number;
  width: number;
  height: number;
  perKm: number;
}

/** How near each pixel is to a road's edge, as `ROAD_KM` says it: what is inside a strip is told from what is outside by how often a line to it crosses its outline. */
function drawRoads(frame: Frame, all: readonly Road[]): Uint8Array {
  const { width, height, perKm } = frame;
  const { inside, outside } = ROAD_KM;
  const reach = outside * perKm;
  const nearest = new Float32Array(width * height).fill(Infinity);
  const within = new Uint8Array(width * height);
  for (const { outlines } of all) {
    const sides = outlines.flatMap((outline) =>
      outline.map((from, index) => {
        const to = outline[(index + 1) % outline.length] ?? from;
        return {
          ax: (from[0] - frame.west) * perKm - 0.5,
          ay: (frame.north - from[1]) * perKm - 0.5,
          bx: (to[0] - frame.west) * perKm - 0.5,
          by: (frame.north - to[1]) * perKm - 0.5,
        };
      }),
    );
    const xs = sides.map(({ ax }) => ax);
    const ys = sides.map(({ ay }) => ay);
    const [low, high] = [Math.max(0, Math.ceil(Math.min(...ys))), Math.min(height - 1, Math.floor(Math.max(...ys)))];
    if (Math.max(...xs) < -reach || Math.min(...xs) > width + reach || low > high + 2 * reach) continue;
    for (let y = low; y <= high; y++) {
      const crossings: number[] = [];
      for (const { ax, ay, bx, by } of sides) {
        if (ay > y !== by > y) crossings.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
      crossings.sort((a, b) => a - b);
      for (let pair = 0; pair + 1 < crossings.length; pair += 2)
        for (let x = Math.max(0, Math.ceil(crossings[pair] ?? 0)); x <= Math.min(width - 1, Math.floor(crossings[pair + 1] ?? 0)); x++) within[y * width + x] = 1;
    }
    for (const { ax, ay, bx, by } of sides) {
      const [dx, dy] = [bx - ax, by - ay];
      const long = dx * dx + dy * dy;
      for (let y = Math.max(0, Math.ceil(Math.min(ay, ay + dy) - reach)); y <= Math.min(height - 1, Math.floor(Math.max(ay, ay + dy) + reach)); y++) {
        for (let x = Math.max(0, Math.ceil(Math.min(ax, ax + dx) - reach)); x <= Math.min(width - 1, Math.floor(Math.max(ax, ax + dx) + reach)); x++) {
          const along = long === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / long));
          const away = Math.hypot(x - ax - along * dx, y - ay - along * dy);
          if (away < (nearest[y * width + x] ?? 0)) nearest[y * width + x] = away;
        }
      }
    }
  }
  return Uint8Array.from(nearest, (away, at) => {
    const km = (within[at] === 1 ? -away : away) / perKm;
    return Math.max(0, Math.min(255, Math.round(((outside - km) / (inside + outside)) * 255)));
  });
}

/** A point so far along a line, by its length. */
function along(line: readonly Point[], share: number): Point {
  const lengths = line.slice(1).map((point, index) => Math.hypot(point[0] - (line[index]?.[0] ?? 0), point[1] - (line[index]?.[1] ?? 0)));
  let left = lengths.reduce((sum, each) => sum + each, 0) * share;
  for (const [index, length] of lengths.entries()) {
    const [from, to] = [line[index], line[index + 1]];
    if (from === undefined || to === undefined) break;
    if (left <= length && length > 0) return [from[0] + ((to[0] - from[0]) * left) / length, from[1] + ((to[1] - from[1]) * left) / length];
    left -= length;
  }
  return line.at(-1) ?? [0, 0];
}

/** The line down the middle of a strip: halfway between its two sides, which run from one of its farthest corners to the other. */
function middleOf(outline: readonly Point[]): Point[] {
  let [first, last, reach] = [0, 0, 0];
  outline.forEach((a, from) => {
    for (let to = from + 1; to < outline.length; to++) {
      const b = outline[to];
      const long = b === undefined ? 0 : Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (long > reach) [first, last, reach] = [from, to, long];
    }
  });
  const one = outline.slice(first, last + 1);
  const other = [...outline.slice(last), ...outline.slice(0, first + 1)].toReversed();
  const steps = Math.max(2, Math.ceil(reach / 0.15));
  const middle: Point[] = [];
  for (let step = 0; step <= steps; step++) {
    const [a, b] = [along(one, step / steps), along(other, step / steps)];
    // Where the sides are far apart this is a junction, not a road, and a line down it would cut across the fields.
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.35) return [];
    middle.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  }
  return middle;
}

interface Sources {
  photo: Mosaic;
  cover: Mosaic;
  shade: Mosaic;
  roads: Road[];
}

/** Calls back with every pixel of a frame and where it is on the national grid. */
function each(frame: Frame, put: (at: Point, x: number, y: number) => void): void {
  for (let y = 0; y < frame.height; y++)
    for (let x = 0; x < frame.width; x++) put(nationalGrid(unproject([frame.west + (x + 0.5) / frame.perKm, frame.north - (y + 0.5) / frame.perKm])), x, y);
}

async function photographOf(frame: Frame, photo: Mosaic, file: string, quality: number): Promise<number> {
  const pixels = new Uint8Array(frame.width * frame.height * 3);
  each(frame, (at, x, y) => {
    for (let band = 0; band < 3; band++) pixels[(y * frame.width + x) * 3 + band] = photo.at(at, band);
  });
  return (
    await sharp(pixels, { raw: { width: frame.width, height: frame.height, channels: 3 } })
      .webp({ quality, effort: 6 })
      .toFile(file)
  ).size;
}

/** What stands on the ground, in shades of grey side by side as `tiles.ts` says. */
async function masksOf(frame: Frame, sources: Sources, file: string): Promise<number> {
  const { width, height } = frame;
  const half: Frame = { ...frame, width: width >> 1, height: height >> 1, perKm: frame.perKm / 2 };
  const stride = width * 3;
  const pixels = new Uint8Array(stride * height);
  const near = drawRoads(frame, sources.roads);
  const busy = drawRoads(
    half,
    sources.roads.filter((road) => road.busy),
  );
  each(frame, (at, x, y) => {
    const [built, water] = [sources.cover.at(at, 0) / 255, sources.cover.at(at, 1) / 255];
    pixels[y * stride + x] = Math.round(255 * (LAND_LEVEL * (1 - water) + (1 - LAND_LEVEL) * built));
    pixels[y * stride + width + x] = near[y * width + x] ?? 0;
  });
  each(half, (at, x, y) => {
    pixels[y * stride + 2 * width + x] = sources.cover.at(at, 2);
    pixels[y * stride + 2 * width + half.width + x] = sources.shade.at(at, 0);
    pixels[(y + half.height) * stride + 2 * width + x] = busy[y * half.width + x] ?? 0;
  });
  return (
    await sharp(pixels, { raw: { width: stride, height, channels: 1 } })
      .webp({ quality: 80, effort: 6 })
      .toFile(file)
  ).size;
}

/** Whether a tile has any of the mainland on it. */
const empty = (frame: Frame, photo: Mosaic): boolean => {
  for (let y = 0; y < frame.height; y += 16) {
    for (let x = 0; x < frame.width; x += 16) {
      if (photo.at(nationalGrid(unproject([frame.west + x / frame.perKm, frame.north - y / frame.perKm])), 1) > 4) return false;
    }
  }
  return true;
};

/** The busiest roads' lines, for the lights that run along them at night. */
function writeTraffic(all: readonly Road[], target: string): void {
  const lines = all
    .filter((road) => road.busy)
    .map((road) => simplify(middleOf(road.outlines[0] ?? []), 0.02))
    .filter((line) => line.length > 1);
  const stored = new Uint16Array(lines.flat().flatMap(([x, y]) => [Math.round((x - WHOLE.west) / STEP_KM), Math.round((WHOLE.north - y) / STEP_KM)]));
  const manifest: TrafficManifest = { stepKm: STEP_KM, lines: lines.map((line) => line.length) };
  writeFileSync(resolve(target, "roads.bin"), stored);
  writeFileSync(resolve(target, "roads.json"), `${JSON.stringify(manifest)}\n`);
  console.log(`${lines.length} lines of busy road, ${stored.byteLength} bytes`);
}

export async function bakeGround(): Promise<void> {
  const target = resolve(import.meta.dirname, "public/ground");
  mkdirSync(target, { recursive: true });
  const sources: Sources = { photo: await photograph(), cover: await cover(), shade: (await readRelief()).shade, roads: await readRoads() };
  writeTraffic(sources.roads, target);
  const whole = (perKm: number): Frame => ({
    west: WHOLE.west,
    north: WHOLE.north,
    width: 2 * Math.round((WHOLE.width * perKm) / 2),
    height: 2 * Math.round((WHOLE.height * perKm) / 2),
    perKm,
  });
  let bytes = await photographOf(whole(WHOLE_PIXELS_PER_KM.photo), sources.photo, resolve(target, "whole.webp"), 74);
  bytes += await masksOf(whole(WHOLE_PIXELS_PER_KM.mask), sources, resolve(target, "whole-masks.webp"));
  console.log(`the whole: ${bytes} bytes`);
  let count = 0;
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const tile = (pixels: number): Frame => ({
        west: WEST + column * TILE_KM - MARGIN_KM,
        north: NORTH - row * TILE_KM + MARGIN_KM,
        width: pixels,
        height: pixels,
        perKm: pixels / (TILE_KM + 2 * MARGIN_KM),
      });
      if (empty(tile(MASK_PIXELS), sources.photo)) continue;
      bytes += await photographOf(tile(TILE_PIXELS), sources.photo, resolve(target, `${column}-${row}.webp`), 70);
      bytes += await masksOf(tile(MASK_PIXELS), sources, resolve(target, `${column}-${row}-masks.webp`));
      count++;
    }
  }
  console.log(`${count} tiles, ${bytes} bytes in all`);
}
