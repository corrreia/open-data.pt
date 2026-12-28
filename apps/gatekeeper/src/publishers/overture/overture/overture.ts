import { GatekeeperError, fixedOrigin, isJsonString, type FeedKindDescription, type JsonObject, type JsonValue, type SourceConfig, type SourceFetch } from "#/index";
import { PORTUGAL, covers, quadkeyOf } from "#/portugal-tiles";
import { OVERTURE_BUCKET_ORIGIN, newestRelease, readChunks, rowGroupsInPortugal, type PlacedRowGroup, type ReadBudget } from "./bucket";
import { decodeColumn, invalid, listsOf, number, perRow, text, type Column, type ListElement } from "./columns";

const MIB = 1024 * 1024;

/**
 * The most one collection reads from the bucket. The December 2026 release
 * took 720 MB for a roads feed: 258 of footers, the rest the few columns read
 * of the 137 row groups around Portugal, mostly geometry.
 */
const MAX_SOURCE_BYTES = 1536 * MIB;

export const OVERTURE_FEEDS = {
  // One row per road segment of the classes the feed names: Overture's own division of a road, whose ID it keeps from release to release.
  roads: { kind: "roads", semantics: { domainSubject: "feature", defaultProductRole: "reference" } },
  // One row per named settlement or neighbourhood, at the point Overture places it.
  localities: { kind: "localities", semantics: { domainSubject: "feature", defaultProductRole: "reference" } },
} as const satisfies Record<string, FeedKindDescription>;

/** The public roads that lead from one place to another. The streets people live on come below them and are left out. */
const ROAD_CLASSES: ReadonlySet<string> = new Set(["motorway", "trunk", "primary", "secondary", "tertiary", "unclassified"]);

export function validateOvertureFeedConfig(config: SourceConfig): SourceConfig {
  const { feed, classes, ...rest } = config;
  if (Object.keys(rest).length > 0) throw new GatekeeperError(`Overture feed configuration does not accept ${Object.keys(rest).join(", ")}`, "invalid-config");
  if (feed === "localities" && classes === undefined) return { feed };
  if (feed !== "roads") throw new GatekeeperError("Overture feeds require feed=roads with classes, or feed=localities", "invalid-config");
  const names = (classes ?? "").split(",");
  if (names.some((name) => !ROAD_CLASSES.has(name)) || new Set(names).size !== names.length)
    throw new GatekeeperError(`Overture roads require classes out of ${[...ROAD_CLASSES].join(", ")}`, "invalid-config");
  return { feed, classes: names.join(",") };
}

const ACCESS = "access_restrictions.list.element";
const SPEED = "speed_limits.list.element";

/** Each of these lists sits together in the file, and is read in one request. */
const ROAD_WHAT = ["id", "names.primary", "subtype", "class", "subclass"] as const;
const ROAD_LINE = ["geometry"] as const;
const ROAD_RULES = [
  `${ACCESS}.access_type`,
  `${ACCESS}.when.during`,
  `${ACCESS}.when.heading`,
  `${ACCESS}.between.list.element`,
  `${SPEED}.max_speed.value`,
  `${SPEED}.max_speed.unit`,
  `${SPEED}.when.during`,
  `${SPEED}.between.list.element`,
  "routes.list.element.ref",
] as const;
const LOCALITY_COLUMNS = [
  "id",
  "geometry",
  "country",
  "subtype",
  "class",
  "names.primary",
  "wikidata",
  "hierarchies.list.element.list.element.subtype",
  "hierarchies.list.element.list.element.name",
  "population",
  "capital_of_divisions.list.element.subtype",
] as const;

const THEMES = {
  roads: { path: "theme=transportation/type=segment", documentation: "https://docs.overturemaps.org/guides/transportation/", columns: [...ROAD_WHAT, ...ROAD_LINE, ...ROAD_RULES] },
  localities: { path: "theme=divisions/type=division", documentation: "https://docs.overturemaps.org/guides/divisions/", columns: LOCALITY_COLUMNS },
} as const;

/**
 * The newest release's rows that fall on Portugal, as JSON lines, or nothing
 * to do when it is the release the last collection read. Overture publishes
 * one a month.
 */
export async function collectOvertureFeed(config: SourceConfig, state: JsonObject | undefined, origin: string, now: Date, fetcher: typeof fetch): Promise<SourceFetch> {
  const { feed, classes } = validateOvertureFeedConfig(config);
  const theme = feed === "roads" ? THEMES.roads : THEMES.localities;
  const bucket = fixedOrigin(origin, OVERTURE_BUCKET_ORIGIN);
  const release = await newestRelease(bucket, theme.path, now, fetcher);
  if (isJsonString(state?.release) && state.release === release.name) return { kind: "not-modified" };
  const budget: ReadBudget = { remainingBytes: MAX_SOURCE_BYTES, requests: 0 };
  const groups = await rowGroupsInPortugal(bucket, release.files, theme.columns, budget, fetcher);
  if (groups.length === 0) throw invalid(`release ${release.name} holds nothing around Portugal`);
  const wanted = new Set((classes ?? "").split(","));
  const read = (group: PlacedRowGroup): Promise<JsonValue[][]> =>
    feed === "roads" ? roadsOf(bucket, group, wanted, budget, fetcher) : localitiesOf(bucket, group, budget, fetcher);
  return {
    kind: "body",
    body: lines(groups, read),
    provenance: {
      sourceUrl: theme.documentation,
      sourcePublishedAt: release.files
        .map((file) => file.lastModified)
        .sort()
        .at(-1)!,
    },
    // Every row group whose bounds meet Portugal's is read whole.
    completeness: "complete",
    state: { release: release.name },
  };
}

/** Each row group's rows as JSON lines, one row group read ahead of the one being written. */
function lines(groups: readonly PlacedRowGroup[], read: (group: PlacedRowGroup) => Promise<JsonValue[][]>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const pending: Promise<JsonValue[][]>[] = [];
  let next = 0;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      while (pending.length < 2 && next < groups.length) {
        const rows = read(groups[next]!);
        // It is awaited in its turn: until then, its failure is not an unhandled one.
        rows.catch(() => undefined);
        pending.push(rows);
        next += 1;
      }
      const rows = await pending.shift();
      if (!rows) {
        controller.close();
        return;
      }
      // A row group with nothing of Portugal still answers the pull, with an empty line no reader counts.
      if (rows.length === 0) controller.enqueue(encoder.encode("\n"));
      for (let start = 0; start < rows.length; start += 1000)
        controller.enqueue(
          encoder.encode(
            rows
              .slice(start, start + 1000)
              .map((row) => `${JSON.stringify(row)}\n`)
              .join(""),
          ),
        );
    },
  });
}

/** Reads and decodes columns that sit together in the file. */
async function columns<const P extends string>(
  origin: string,
  placed: PlacedRowGroup,
  paths: readonly P[],
  budget: ReadBudget,
  fetcher: typeof fetch,
): Promise<(path: P) => Column> {
  const chunks = await readChunks(origin, placed, paths, budget, fetcher);
  return (path) => {
    const { chunk, bytes } = chunks.get(path)!;
    return decodeColumn(bytes, chunk.leaf, placed.group.rows);
  };
}

/** One row group's roads of the wanted classes: `[id, name, ref, class, link, maxSpeed, oneWay, coordinates]`. */
async function roadsOf(origin: string, placed: PlacedRowGroup, wanted: ReadonlySet<string>, budget: ReadBudget, fetcher: typeof fetch): Promise<JsonValue[][]> {
  const what = await columns(origin, placed, ROAD_WHAT, budget, fetcher);
  const subtypes = perRow(what("subtype"));
  const classes = perRow(what("class")).map(text);
  const selected = classes.flatMap((name, row) => (name !== null && wanted.has(name) && text(subtypes[row]) === "road" ? [row] : []));
  if (selected.length === 0) return [];

  const drawn = await columns(origin, placed, ROAD_LINE, budget, fetcher);
  const geometries = perRow(drawn("geometry"));
  const placedRows = selected.flatMap((row) => {
    const coordinates = lineString(geometries[row]);
    const [longitude, latitude] = coordinates[Math.floor(coordinates.length / 2)]!;
    return covers(PORTUGAL, quadkeyOf(latitude, longitude)) ? [{ row, coordinates }] : [];
  });
  if (placedRows.length === 0) return [];

  const rules = await columns(origin, placed, ROAD_RULES, budget, fetcher);
  const rows = placedRows.map(({ row }) => row);
  const oneWay = oneWays(rules, rows);
  const maxSpeed = speedLimits(rules, rows);
  const refs = listsOf(rules("routes.list.element.ref"), rows);
  const ids = perRow(what("id"));
  const names = perRow(what("names.primary"));
  const subclasses = perRow(what("subclass"));
  return placedRows.map(({ row, coordinates }, index) => {
    const references = refs[index]!.map((route) => text(route.values[0])).filter((ref) => ref !== null);
    return [
      text(ids[row]),
      text(names[row]),
      references.length > 0 ? [...new Set(references)].join("; ") : null,
      classes[row]!,
      text(subclasses[row]) === "link",
      maxSpeed(index),
      oneWay(index),
      coordinates.map(([longitude, latitude]) => [longitude, latitude]),
    ];
  });
}

/** The one direction traffic may take along the whole of a segment, or null when it may take both. */
function oneWays(
  rules: (path: `${typeof ACCESS}.${"access_type" | "when.during" | "when.heading" | "between.list.element"}`) => Column,
  rows: readonly number[],
): (at: number) => string | null {
  const types = listsOf(rules(`${ACCESS}.access_type`), rows);
  const during = listsOf(rules(`${ACCESS}.when.during`), rows);
  const headings = listsOf(rules(`${ACCESS}.when.heading`), rows);
  const parts = listsOf(rules(`${ACCESS}.between.list.element`), rows);
  return (at) => {
    for (const [index, type] of types[at]!.entries()) {
      if (text(type.values[0]) !== "denied" || text(during[at]![index]?.values[0]) !== null || share(parts[at]![index]) < 1) continue;
      const denied = text(headings[at]![index]?.values[0]);
      if (denied === "backward") return "forward";
      if (denied === "forward") return "backward";
    }
    return null;
  };
}

/** The limit for every vehicle at every hour over most of a segment, in km/h. */
function speedLimits(
  rules: (path: `${typeof SPEED}.${"max_speed.value" | "max_speed.unit" | "when.during" | "between.list.element"}`) => Column,
  rows: readonly number[],
): (at: number) => number | null {
  const values = listsOf(rules(`${SPEED}.max_speed.value`), rows);
  const units = listsOf(rules(`${SPEED}.max_speed.unit`), rows);
  const during = rules(`${SPEED}.when.during`);
  const parts = listsOf(rules(`${SPEED}.between.list.element`), rows);
  const conditions = listsOf(during, rows);
  // Any condition at all (a heading, lorries, wet weather) makes `when` present, whichever of its fields holds it.
  const conditional = during.leaf.presentAt.get(`${SPEED}.when`)!;
  return (at) => {
    for (const [index, limit] of values[at]!.entries()) {
      const value = number(limit.values[0]);
      if (value === null || text(units[at]![index]?.values[0]) !== "km/h" || conditions[at]![index]!.definition >= conditional) continue;
      if (share(parts[at]![index]) > 0.5) return value;
    }
    return null;
  };
}

/** How much of a segment a rule applies to: all of it, unless it names the two ends between which it does. */
function share(between: ListElement | undefined): number {
  const [from, to] = (between?.values ?? []).map(number);
  return from == null || to == null ? 1 : to - from;
}

/** The points of a WKB line, at the ten-millionth of a degree OpenStreetMap keeps. */
function lineString(value: number | Uint8Array | undefined): [number, number][] {
  const bytes = value instanceof Uint8Array ? value : new Uint8Array();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 9 || bytes[0] !== 1 || view.getUint32(1, true) !== 2) throw invalid("a road's geometry is not a line");
  const count = view.getUint32(5, true);
  if (count < 2 || bytes.byteLength !== 9 + 16 * count) throw invalid("a road's geometry is malformed");
  return Array.from({ length: count }, (_, index) => [degrees(view.getFloat64(9 + 16 * index, true)), degrees(view.getFloat64(17 + 16 * index, true))]);
}

function point(value: number | Uint8Array | undefined): [number, number] {
  const bytes = value instanceof Uint8Array ? value : new Uint8Array();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength !== 21 || bytes[0] !== 1 || view.getUint32(1, true) !== 1) throw invalid("a locality's geometry is not a point");
  return [degrees(view.getFloat64(5, true)), degrees(view.getFloat64(13, true))];
}

function degrees(value: number): number {
  return Math.round(value * 1e7) / 1e7;
}

/** The kinds of division people live in and name. Municipalities, districts and the country are DGT's to draw. */
const LOCALITY_KINDS: ReadonlySet<string> = new Set(["locality", "borough", "macrohood", "neighborhood", "microhood"]);

/** One row group's localities: `[id, name, kind, class, municipality, district, municipalSeat, districtSeat, population, wikidata, longitude, latitude]`. */
async function localitiesOf(origin: string, placed: PlacedRowGroup, budget: ReadBudget, fetcher: typeof fetch): Promise<JsonValue[][]> {
  const read = await columns(origin, placed, LOCALITY_COLUMNS, budget, fetcher);
  const countries = perRow(read("country"));
  const kinds = perRow(read("subtype")).map(text);
  const selected = kinds.flatMap((kind, row) => (kind !== null && LOCALITY_KINDS.has(kind) && text(countries[row]) === "PT" ? [row] : []));
  if (selected.length === 0) return [];
  const [ids, geometries, classes, names, wikidata, populations] = [
    perRow(read("id")),
    perRow(read("geometry")),
    perRow(read("class")),
    perRow(read("names.primary")),
    perRow(read("wikidata")),
    perRow(read("population")),
  ];
  const ancestorKinds = listsOf(read("hierarchies.list.element.list.element.subtype"), selected);
  const ancestorNames = listsOf(read("hierarchies.list.element.list.element.name"), selected);
  const capitals = listsOf(read("capital_of_divisions.list.element.subtype"), selected);
  return selected.map((row, index) => {
    const ancestor = (kind: string): string | null => {
      const at = ancestorKinds[index]![0]?.values.findIndex((value) => text(value) === kind) ?? -1;
      return at < 0 ? null : text(ancestorNames[index]![0]?.values[at]);
    };
    const seats = new Set(capitals[index]!.map((capital) => text(capital.values[0])));
    return [
      text(ids[row]),
      text(names[row]),
      kinds[row]!,
      text(classes[row]),
      ancestor("county"),
      ancestor("region"),
      seats.has("county"),
      seats.has("region"),
      number(populations[row]),
      text(wikidata[row]),
      ...point(geometries[row]),
    ];
  });
}
