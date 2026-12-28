/**
 * Writes `public/data.json`, the prices and the outlines the page draws: `pnpm --filter @open-data-pt/casas bake`.
 *
 * All of it comes from open-data.pt's public API: INE's median sale prices, DGT's boundary segments and municipalities, the
 * towns from Overture Maps, and the islands' outlines from IPMA's warning areas. It changes once a year and the segments alone are 70 MB, so the result is checked in.
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Homes, Point, Town } from "./src/data.ts";

/** open-data.pt, or a kernel run with `pnpm dev` when `OPEN_DATA_API` names one. */
const API = `${process.env["OPEN_DATA_API"] ?? "https://open-data.pt"}/api/products`;
const SIMPLIFY_KM = 0.55;
/** Rings smaller than this, in square kilometres, would not be seen. */
const SMALLEST_RING = 1;
const COS = Math.cos((39.6 * Math.PI) / 180);

interface Page<Row> {
  data: Row[];
  nextCursor?: string | null;
}
interface PricePoint {
  seriesKey: string;
  value: number | null;
}
type Geometry =
  | { type: "LineString"; coordinates: Point[] }
  | { type: "MultiLineString"; coordinates: Point[][] }
  | { type: "Polygon"; coordinates: Point[][] }
  | { type: "MultiPolygon"; coordinates: Point[][][] };
interface Segment {
  ea_direita?: string;
  ea_esquerda?: string;
  geometry?: Geometry;
}
interface Municipality {
  dtmn: string;
  municipio: string;
  distrito_ilha: string;
}
interface Locality {
  municipality: string | null;
  municipal_seat: boolean;
  region: string;
  longitude: number;
  latitude: number;
}
interface WarningArea {
  areaCode: string;
  surface?: string;
  geometry?: Geometry;
}

async function get<Row>(path: string): Promise<Page<Row>> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const answer = await fetch(`${API}/${path}`);
    if (answer.ok) return answer.json();
    if (answer.status !== 429) throw new Error(`${path}: ${answer.status}`);
    // The API allows 30 of these requests a minute.
    await new Promise((done) => setTimeout(done, 20_000));
  }
  throw new Error(`${path}: still refused`);
}
async function everyPage<Row>(path: string): Promise<Row[]> {
  const rows: Row[] = [];
  let cursor = "";
  do {
    const page = await get<Row>(`${path}${cursor && `&cursor=${encodeURIComponent(cursor)}`}`);
    rows.push(...page.data);
    cursor = page.nextCursor ?? "";
  } while (cursor);
  return rows;
}
const records = <Row>(product: string): Promise<Row[]> => everyPage<Row>(`${product}/records?limit=500`);
const pricesOf = (year: number): Promise<PricePoint[]> =>
  everyPage<PricePoint>(`ine-median-home-sale-price-series/series/range?from=${year - 1}-12-15T00:00:00Z&to=${year}-06-01T00:00:00Z&limit=1000`);

/** Kilometres on a flat plane, x to the east and y to the north, from the middle of the mainland. */
const project = ([longitude, latitude]: Point): Point => [(longitude + 7.95) * 111.32 * COS, (latitude - 39.55) * 110.95];
const round = ([x, y]: Point): Point => [Math.round(x * 100) / 100, Math.round(y * 100) / 100];

/** Leaves out the points that are less than `SIMPLIFY_KM` from the line without them. */
function simplify(line: Point[]): Point[] {
  const [first, last] = [line[0], line.at(-1)];
  if (!first || !last || line.length < 3) return line;
  const [dx, dy] = [last[0] - first[0], last[1] - first[1]];
  const length = Math.hypot(dx, dy);
  let [worst, at] = [0, 0];
  line.slice(1, -1).forEach(([x, y], i) => {
    const [px, py] = [x - first[0], y - first[1]];
    const off = length < 1e-9 ? Math.hypot(px, py) : Math.abs(px * dy - py * dx) / length;
    if (off > worst) [worst, at] = [off, i + 1];
  });
  if (worst <= SIMPLIFY_KM) return [first, last];
  return [...simplify(line.slice(0, at + 1)).slice(0, -1), ...simplify(line.slice(at))];
}

function areaOf(ring: Point[]): number {
  let twice = 0;
  ring.forEach(([x, y], i) => {
    const [u, v] = ring.at(i - 1) ?? [x, y];
    twice += u * y - x * v;
  });
  return Math.abs(twice / 2);
}

/** Joins segments end to end into closed rings. */
function stitch(lines: Point[][]): Point[][] {
  const key = (point: Point | undefined): string => (point ? `${Math.round(point[0] * 200)},${Math.round(point[1] * 200)}` : "");
  const left = new Set(lines);
  const rings: Point[][] = [];
  for (const line of lines) {
    if (!left.delete(line)) continue;
    const ring = [...line];
    while (key(ring[0]) !== key(ring.at(-1))) {
      const end = key(ring.at(-1));
      const next = [...left].find((other) => key(other[0]) === end || key(other.at(-1)) === end);
      if (!next) break;
      left.delete(next);
      ring.push(...(key(next[0]) === end ? next : next.toReversed()).slice(1));
    }
    if (key(ring[0]) === key(ring.at(-1)) && ring.length > 3) rings.push(ring.slice(0, -1));
  }
  return rings;
}

const plain = (name = ""): string => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** The newest year INE has published. Its median is of a whole year, dated the first of January. */
let year = new Date().getUTCFullYear();
let points = await pricesOf(year);
while (points.length === 0 && year > 2023) points = await pricesOf(--year);

const [{ data: segments }, mainland, madeira, azores, farAzores, { data: localities }, areas] = await Promise.all([
  get<Segment>("dgt-caop-trocos/records/all"),
  records<Municipality>("dgt-caop-municipios"),
  records<Municipality>("dgt-caop-madeira-municipios"),
  records<Municipality>("dgt-caop-acores-central-oriental-municipios"),
  records<Municipality>("dgt-caop-acores-ocidental-municipios"),
  get<Locality>("overture-localities/records/all"),
  records<WarningArea>("ipma-warning-areas"),
]);

// An INE code is the NUTS 3 region (three characters), then the municipality (four), then the parish (two); H1 is every home, new and used.
const prices = new Map(points.filter((point) => point.seriesKey.endsWith(":H1")).map((point) => [point.seriesKey.split(":")[0]?.slice(3), point.value]));

/** Which part of the country a municipality's code is of, as Overture Maps names it. */
const regionOf = (code: string): string => (code.startsWith("3") ? "Madeira" : code.startsWith("4") ? "Azores" : "Mainland");
/** Where a municipality's own town is. The town of Calheta de São Jorge is just Calheta. */
function seatOf({ dtmn, municipio }: Municipality): Point | null {
  const seats = localities.filter((place) => place.municipal_seat && place.region === regionOf(dtmn));
  const seat =
    seats.find((place) => plain(place.municipality ?? "") === plain(municipio)) ??
    seats.find((place) => place.municipality && plain(municipio).startsWith(`${plain(place.municipality)} de `));
  return seat ? round(project([seat.longitude, seat.latitude])) : null;
}

const borders = new Map<string, Point[][]>();
for (const { ea_direita, ea_esquerda, geometry } of segments) {
  // A side is a parish of Portugal when its code has six digits; the first four are the municipality.
  const sides = [ea_direita, ea_esquerda].map((side) => (side?.length === 6 ? side.slice(0, 4) : undefined));
  if (sides[0] === sides[1]) continue;
  const lines = geometry?.type === "LineString" ? [geometry.coordinates] : geometry?.type === "MultiLineString" ? geometry.coordinates : [];
  for (const line of lines) {
    const thin = simplify(line.map(project));
    for (const side of sides) if (side) borders.set(side, [...(borders.get(side) ?? []), thin]);
  }
}

function townOf(municipality: Municipality): Town {
  const { dtmn: code, municipio: name, distrito_ilha: district } = municipality;
  const rings = stitch(borders.get(code) ?? [])
    .filter((ring) => areaOf(ring) > SMALLEST_RING)
    .sort((a, b) => areaOf(b) - areaOf(a))
    .map((ring) => ring.map(round));
  const town: Town = { code, name, district, at: seatOf(municipality), price: prices.get(code) ?? null };
  if (rings.length > 0) town.rings = rings;
  return town;
}
const towns = [...mainland, ...madeira, ...azores, ...farAzores].map(townOf).sort((a, b) => a.name.localeCompare(b.name, "pt") || a.code.localeCompare(b.code));

const ISLANDS = ["AOC", "ACE", "AOR", "MCN", "MCS", "MRM", "MPS"];
const islands = ISLANDS.map((code) => {
  const geometry = areas.find((area) => area.areaCode === code && area.surface === "land")?.geometry;
  const polygons = geometry?.type === "Polygon" ? [geometry.coordinates] : geometry?.type === "MultiPolygon" ? geometry.coordinates : [];
  if (polygons.length === 0) throw new Error(`ipma-warning-areas has no land for ${code}`);
  return { code, rings: polygons.map(([shore]) => simplify((shore ?? []).map(project)).map(round)) };
});

const homes: Homes = { year, towns, islands };
const rows = towns.map((town) => JSON.stringify(town)).join(",\n");
writeFileSync(resolve(import.meta.dirname, "public/data.json"), `{"year":${homes.year},"towns":[\n${rows}\n],\n"islands":${JSON.stringify(homes.islands)}}\n`);
const names = (list: Town[]): string => list.map((town) => town.name).join(", ") || "none";
console.log(`${year}: ${towns.length} towns; no price: ${names(towns.filter((town) => town.price === null))}; not placed: ${names(towns.filter((town) => !town.at))}`);
console.log(`no outline on the mainland: ${names(towns.filter((town) => town.code < "1900" && !town.rings))}`);
