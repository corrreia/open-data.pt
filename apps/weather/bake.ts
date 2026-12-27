/**
 * Bakes what the page draws and does not read live:
 * `pnpm --filter @open-data-pt/weather bake terrain`, `… bake water`, `… bake places` and `… bake ground`.
 *
 * The shore and the frontier come from DGT's boundary segments (CAOP) on open-data.pt, and the
 * height of the land from DGT's geodetic vertices and principal summits there. Those stand on high
 * ground, so the valleys come from LNEG's wells and boreholes and from the bands of DGT's relief map,
 * which `bake-ground.ts` reads, as it does the photograph the land is covered with. The products change about once a year, and their
 * segments alone are 70 MB, so the result is checked in under `public/` rather than read on every visit.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { bakeGround, heightField } from "./bake-ground.ts";
import type { Place } from "./src/places.ts";
import type { TerrainManifest, TerrainSource, WaterManifest } from "./src/terrain/format.ts";
import { densify, Heights, Land, type Point, project, signedArea, simplify, stitchRings } from "./src/terrain/geometry.ts";

/** open-data.pt, or a kernel run with `pnpm dev` when `OPEN_DATA_API` names one. */
const API = `${process.env["OPEN_DATA_API"] ?? "https://open-data.pt"}/api/products`;

const GRID_KM = 1;
const SHORE_KM = 0.05;
const SHORE_SPACING_KM = 0.25;
const BORDER_KM = 0.15;
/** A grid point this close to the shore would make slivers against it. */
const SHORE_CLEARANCE_KM = 0.35;
/** Rocks and islets smaller than this are left to the sea. */
const SMALLEST_RING_KM2 = 0.5;
const STEP_KM = 0.01;
const STEP_METRES = 0.1;
const RIVER_KM = 0.12;
const LAGOON_KM = 0.04;

interface Row {
  geometry?: { type: string; coordinates: never };
  latitude?: number;
  longitude?: number;
  ea_direita?: string;
  ea_esquerda?: string;
  nome?: string;
  H_topo_?: string;
  Altitude_m?: number;
  cota?: number | null;
  dtmn?: string;
  municipio?: string;
  distrito_ilha?: string;
  areaCode?: string;
  surface?: string;
}

async function read(product: string): Promise<{ rows: Row[]; source: TerrainSource }> {
  const [about, records] = await Promise.all([fetch(`${API}/${product}`), fetch(`${API}/${product}/records/all`)]);
  if (!about.ok || !records.ok) throw new Error(`${product}: ${about.status} ${records.status}`);
  // SAFETY: the two answers are open-data.pt's product and record-list shapes, of which these are the fields read.
  const { title, attribution, licence } = (await about.json()) as { title: string; attribution: string; licence: { name: string } };
  // SAFETY: as above.
  const { data } = (await records.json()) as { data: Row[] };
  return { rows: data, source: { product, title, attribution, licence: licence.name, rows: data.length } };
}

function linesOf(row: Row): Point[][] {
  const geometry = row.geometry;
  if (geometry === undefined) return [];
  // SAFETY: GeoJSON says a LineString holds positions and a MultiLineString holds lists of them.
  const lines =
    geometry.type === "LineString" ? [geometry.coordinates as [number, number][]] : geometry.type === "MultiLineString" ? (geometry.coordinates as [number, number][][]) : [];
  return lines.map((line) => line.map((position) => project(position)));
}

/** The outer outline of every polygon of a row; holes (islands in a lagoon) are left to the eye. */
function outlinesOf(row: Row): Point[][] {
  const geometry = row.geometry;
  if (geometry === undefined) return [];
  // SAFETY: GeoJSON says a Polygon holds rings of positions and a MultiPolygon holds lists of them.
  const polygons =
    geometry.type === "Polygon" ? [geometry.coordinates as [number, number][][]] : geometry.type === "MultiPolygon" ? (geometry.coordinates as [number, number][][][]) : [];
  return polygons.flatMap((polygon) => (polygon[0] === undefined ? [] : [polygon[0].map((position) => project(position))]));
}

const target = resolve(import.meta.dirname, "public");

async function bakeTerrain(): Promise<void> {
  const segments = await read("dgt-caop-trocos");
  const vertices = await read("dgt-rgn-vertices-geodesicos");
  const summits = await read("dgt-serras-cumes-principais");

  // A segment names the parish on either side of it by its six-digit code. On the outline of the mainland
  // one side is no parish: CAOP writes 99 for the ocean, 97 for other water (Lisbon's bank of the Tagus) and 98 for Spain.
  const outside = (row: Row): string | undefined => [row.ea_direita, row.ea_esquerda].find((side) => side?.length !== 6);
  const edge = segments.rows.filter((row) => outside(row) !== undefined).flatMap(linesOf);
  const shoreLines = segments.rows.filter((row) => outside(row) === "99" || outside(row) === "97").flatMap(linesOf);
  const rings = stitchRings(edge, 0.001)
    .filter((ring) => Math.abs(signedArea(ring)) >= SMALLEST_RING_KM2)
    .toSorted((a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a)))
    .map((ring) => densify(simplify([...ring, ring[0] ?? [0, 0]], SHORE_KM).slice(0, -1), SHORE_SPACING_KM, true));
  const mainland = rings[0];
  if (mainland === undefined || Math.abs(signedArea(mainland)) < 80_000) throw new Error("the coast and frontier segments no longer close around the mainland");
  const land = new Land(rings);

  // The frontier is land: only the shore is at sea level.
  const shore = new Heights(2);
  for (const line of shoreLines) for (const point of densify(line, SHORE_SPACING_KM, false)) shore.add(point, 0);

  const waters = await read("lneg-pontos-de-agua");
  const boreholes = await read("lneg-sondagens");

  const heights = new Heights(2);
  const known: [Point, number][] = [];
  for (const line of shoreLines) for (const point of densify(simplify(line, SHORE_KM), 1, false)) heights.add(point, 0);
  for (const row of vertices.rows) {
    const metres = Number(row.H_topo_);
    if (row.longitude !== undefined && row.latitude !== undefined && Number.isFinite(metres)) known.push([project([row.longitude, row.latitude]), metres]);
  }
  for (const row of summits.rows) {
    if (row.longitude !== undefined && row.latitude !== undefined && row.Altitude_m !== undefined) known.push([project([row.longitude, row.latitude]), row.Altitude_m]);
  }
  // Wells and boreholes are in the valleys, where the marks of the survey are not.
  for (const row of [...waters.rows, ...boreholes.rows]) {
    if (row.longitude !== undefined && row.latitude !== undefined && row.cota !== undefined && row.cota !== null) known.push([project([row.longitude, row.latitude]), row.cota]);
  }
  for (const [point, metres] of known) heights.add(point, metres);
  const heightAt = await heightField(heights, known);

  /** Whether a ring point is on the shore rather than the frontier: a shore sample lies within reach of it. */
  function onShore(point: Point): boolean {
    return shore.near(point, SHORE_SPACING_KM * 2.5);
  }

  const points: number[] = [];
  for (const ring of rings) for (const point of ring) points.push(point[0], point[1], onShore(point) ? 0 : heightAt(point));

  const xs = mainland.map((point) => point[0]);
  const ys = mainland.map((point) => point[1]);
  const west = Math.floor(Math.min(...xs)) - 1;
  const south = Math.floor(Math.min(...ys)) - 1;
  const east = Math.ceil(Math.max(...xs)) + 1;
  const north = Math.ceil(Math.max(...ys)) + 1;
  // A triangular lattice: rows offset by half a step, so the mesh has no grain.
  const rowKm = (GRID_KM * Math.sqrt(3)) / 2;
  for (let row = 0, y = south; y <= north; row++, y = south + row * rowKm) {
    for (let x = west + (row % 2) * (GRID_KM / 2); x <= east; x += GRID_KM) {
      const point: Point = [x, y];
      if (land.has(point) && !shore.near(point, SHORE_CLEARANCE_KM)) points.push(x, y, Math.max(0.5, heightAt(point)));
    }
  }

  const district = (parish: string | undefined): string => (parish ?? "").slice(0, 2);
  const borderLines = segments.rows
    .filter((row) => outside(row) === undefined && district(row.ea_direita) !== district(row.ea_esquerda))
    .flatMap(linesOf)
    .map((line) => densify(simplify(line, BORDER_KM), 1, false));
  const borders: number[] = [];
  for (const line of borderLines) for (const point of line) borders.push(point[0], point[1], heightAt(point));

  const stored = new Uint16Array(points.length + borders.length);
  [...points, ...borders].forEach((value, index) => {
    const quantized = index % 3 === 0 ? (value - west) / STEP_KM : index % 3 === 1 ? (value - south) / STEP_KM : value / STEP_METRES;
    stored[index] = Math.max(0, Math.min(65_535, Math.round(quantized)));
  });

  const manifest: TerrainManifest = {
    bakedAt: new Date().toISOString(),
    west,
    south,
    stepKm: STEP_KM,
    stepMetres: STEP_METRES,
    points: points.length / 3,
    rings: rings.map((ring) => ring.length),
    borders: borderLines.map((line) => line.length),
    sources: [segments.source, vertices.source, summits.source, waters.source, boreholes.source],
  };
  writeFileSync(resolve(target, "terrain.bin"), stored);
  writeFileSync(resolve(target, "terrain.json"), `${JSON.stringify(manifest)}\n`);
  console.log(`${manifest.points} points, ${rings.length} rings, ${borderLines.length} border lines, ${stored.byteLength} bytes`);
}

/** Rivers and lagoons, as APA draws them, thinned to what a map of the whole country can show. */
async function bakeWater(): Promise<void> {
  const rivers = await read("apa-river-water-bodies");
  const lagoons = await read("apa-public-lagoons");
  // SAFETY: terrain.json is what bakeTerrain wrote from a TerrainManifest.
  const terrain = JSON.parse(readFileSync(resolve(target, "terrain.json"), "utf8")) as TerrainManifest;

  const riverLines = rivers.rows
    .flatMap(linesOf)
    .map((line) => simplify(line, RIVER_KM))
    .filter((line) => line.length > 1);
  const lagoonRings = lagoons.rows
    .flatMap(outlinesOf)
    .map((ring) => simplify(ring, LAGOON_KM))
    .filter((ring) => ring.length > 3);
  const stored = new Uint16Array(
    [...riverLines, ...lagoonRings].flat(2).map((value, index) => Math.max(0, Math.min(65_535, Math.round((value - (index % 2 === 0 ? terrain.west : terrain.south)) / STEP_KM)))),
  );
  const manifest: WaterManifest = {
    bakedAt: new Date().toISOString(),
    west: terrain.west,
    south: terrain.south,
    stepKm: STEP_KM,
    rivers: riverLines.map((line) => line.length),
    lagoons: lagoonRings.map((ring) => ring.length),
    sources: [rivers.source, lagoons.source],
  };
  writeFileSync(resolve(target, "water.bin"), stored);
  writeFileSync(resolve(target, "water.json"), `${JSON.stringify(manifest)}\n`);
  console.log(`${riverLines.length} river lines, ${lagoonRings.length} lagoon outlines, ${stored.byteLength} bytes`);
}

/**
 * Where the town hall of each island municipality stands. DGT serves the islands' boundaries without
 * their shapes, so these are written by hand, and the bake checks each against IPMA's warning areas.
 */
const ISLAND_SEATS = new Map<string, readonly [area: string, longitude: number, latitude: number]>([
  ["Calheta", ["MCS", -17.177, 32.72]],
  ["Câmara de Lobos", ["MCS", -16.977, 32.65]],
  ["Funchal", ["MCS", -16.908, 32.65]],
  ["Machico", ["MCS", -16.767, 32.716]],
  ["Ponta do Sol", ["MCS", -17.104, 32.681]],
  ["Porto Moniz", ["MCN", -17.17, 32.866]],
  ["Ribeira Brava", ["MCS", -17.064, 32.673]],
  ["Santa Cruz", ["MCS", -16.793, 32.689]],
  ["Santana", ["MCN", -16.882, 32.805]],
  ["São Vicente", ["MCN", -17.043, 32.797]],
  ["Porto Santo", ["MPS", -16.336, 33.06]],
  ["Vila do Porto", ["AOR", -25.148, 36.95]],
  ["Lagoa", ["AOR", -25.573, 37.746]],
  ["Nordeste", ["AOR", -25.147, 37.831]],
  ["Ponta Delgada", ["AOR", -25.668, 37.741]],
  ["Povoação", ["AOR", -25.244, 37.748]],
  ["Ribeira Grande", ["AOR", -25.519, 37.82]],
  ["Vila Franca do Campo", ["AOR", -25.434, 37.717]],
  ["Angra do Heroísmo", ["ACE", -27.218, 38.656]],
  ["Praia da Vitória", ["ACE", -27.067, 38.733]],
  ["Santa Cruz da Graciosa", ["ACE", -28.011, 39.085]],
  ["Calheta de São Jorge", ["ACE", -28.012, 38.603]],
  ["Velas", ["ACE", -28.207, 38.681]],
  ["Lajes do Pico", ["ACE", -28.254, 38.397]],
  ["Madalena", ["ACE", -28.525, 38.536]],
  ["São Roque do Pico", ["ACE", -28.318, 38.516]],
  ["Horta", ["ACE", -28.627, 38.534]],
  ["Lajes das Flores", ["AOC", -31.18, 39.379]],
  ["Santa Cruz das Flores", ["AOC", -31.129, 39.453]],
  ["Corvo", ["AOC", -31.112, 39.673]],
]);

/** IPMA's warning area for each mainland district, by the first two figures of its municipalities' codes. */
const DISTRICT_AREAS = ["AVR", "BJA", "BRG", "BGC", "CBO", "CBR", "EVR", "FAR", "GDA", "LRA", "LSB", "PTG", "PTO", "STM", "STB", "VCT", "VRL", "VIS"];

const rounded = (value: number): number => Math.round(value * 1000) / 1000;
const slugOf = (name: string): string =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-");

/** Every municipality with its middle and its warning area, and the outlines of the warning areas. */
async function bakePlaces(): Promise<void> {
  const areas = await read("ipma-warning-areas");
  const mainland = await read("dgt-caop-municipios");
  const islands = [await read("dgt-caop-madeira-municipios"), await read("dgt-caop-acores-central-oriental-municipios"), await read("dgt-caop-acores-ocidental-municipios")];

  const outlines: Record<string, [number, number][][]> = {};
  for (const row of areas.rows) {
    const { areaCode, geometry } = row;
    if (areaCode === undefined || geometry === undefined || row.surface !== "land") continue;
    // SAFETY: GeoJSON says a Polygon holds rings of positions and a MultiPolygon holds lists of them.
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates as [number, number][][]] : (geometry.coordinates as [number, number][][][]);
    outlines[areaCode] = polygons.flatMap((polygon) => polygon.slice(0, 1)).map((ring) => ring.map(([longitude, latitude]) => [rounded(longitude), rounded(latitude)]));
  }

  const places: Omit<Place, "official">[] = [];
  for (const row of mainland.rows) {
    const area = DISTRICT_AREAS[Number(row.dtmn?.slice(0, 2)) - 1];
    if (row.dtmn === undefined || row.municipio === undefined || row.distrito_ilha === undefined || row.longitude === undefined || row.latitude === undefined || area === undefined)
      throw new Error(`a mainland municipality came without what it is placed by: ${JSON.stringify(row)}`);
    places.push({
      code: row.dtmn,
      slug: slugOf(row.municipio),
      name: row.municipio,
      district: row.distrito_ilha,
      area,
      longitude: rounded(row.longitude),
      latitude: rounded(row.latitude),
    });
  }
  for (const row of islands.flatMap((each) => each.rows)) {
    const seat = ISLAND_SEATS.get(row.municipio ?? "");
    if (row.dtmn === undefined || row.municipio === undefined || row.distrito_ilha === undefined || seat === undefined) throw new Error(`no seat is written for ${row.municipio}`);
    const [area, longitude, latitude] = seat;
    const at = project([longitude, latitude]);
    const off = Math.min(...(outlines[area] ?? []).flat().map((position) => Math.hypot(project(position)[0] - at[0], project(position)[1] - at[1])));
    if (off > 6) throw new Error(`${row.municipio} is written ${off.toFixed(1)} km from the shore of ${area}`);
    const name = slugOf(row.municipio);
    // The mainland has a Lagoa too.
    const slug = places.some((place) => place.slug === name) ? `${name}-${slugOf(row.distrito_ilha.replace(/^Ilha d[aeo]s? /u, ""))}` : name;
    places.push({ code: row.dtmn, slug, name: row.municipio, district: row.distrito_ilha, area, longitude, latitude });
  }
  if (new Set(places.map((place) => place.slug)).size !== places.length) throw new Error("two municipalities share an address");
  places.sort((a, b) => a.name.localeCompare(b.name, "pt"));
  writeFileSync(resolve(import.meta.dirname, "src/places.json"), `${JSON.stringify(places, undefined, 0).replaceAll("},{", "},\n{")}\n`);
  writeFileSync(resolve(target, "areas.json"), `${JSON.stringify(outlines)}\n`);
  console.log(`${places.length} municipalities, ${Object.keys(outlines).length} warning areas`);
}

const part = process.argv[2];
if (part === "terrain") await bakeTerrain();
else if (part === "water") await bakeWater();
else if (part === "places") await bakePlaces();
else if (part === "ground") await bakeGround();
else throw new Error("say what to bake: terrain, water, places or ground");
