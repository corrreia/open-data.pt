import {
  GatekeeperError,
  field,
  isJsonArray,
  isJsonNumber,
  isJsonString,
  streamNdjson,
  type CanonicalSchema,
  type JsonObject,
  type JsonValue,
  type ProductDeclaration,
  type NormalizedRow,
  type StreamingTransform,
  type TransformContext,
} from "#/index";
import { partOfPortugal } from "#/portugal-tiles";

const ROADS: CanonicalSchema = {
  fields: [
    field("id", "identifier", false, undefined, "Overture segment ID"),
    field("name", "string", true),
    field("ref", "string", true, undefined, "Road number"),
    field("class", "category", false),
    field("link", "boolean", false, undefined, "Slip road"),
    field("max_speed_kmh", "number", true, "km/h", "Speed limit"),
    field("one_way", "category", true, undefined, "One way, along the line"),
    field("region", "category", false),
    field("geometry", "geometry", false),
  ],
};

const LOCALITIES: CanonicalSchema = {
  fields: [
    field("id", "identifier", false, undefined, "Overture division ID"),
    field("name", "string", false),
    field("kind", "category", false),
    field("class", "category", true),
    field("municipality", "string", true),
    field("district", "string", true, undefined, "District or autonomous region"),
    field("municipal_seat", "boolean", false, undefined, "Seat of its municipality"),
    field("district_seat", "boolean", false, undefined, "Seat of its district or region"),
    field("population", "number", true, "people"),
    field("wikidata", "identifier", true),
    field("region", "category", false),
    field("latitude", "latitude", false),
    field("longitude", "longitude", false),
  ],
};

/** The longest road of the December 2026 release has 858 points, some 25 KB. */
const MAX_LINE_BYTES = 1024 * 1024;

function road(line: readonly JsonValue[]): JsonObject | undefined {
  const [id, name, ref, roadClass, link, maxSpeed, oneWay, coordinates] = line;
  if (!isJsonString(id) || !isJsonString(roadClass) || !isJsonArray(coordinates)) return undefined;
  const middle = coordinates[Math.floor(coordinates.length / 2)];
  if (!isJsonArray(middle) || !isJsonNumber(middle[0]) || !isJsonNumber(middle[1])) return undefined;
  return {
    id,
    name: name ?? null,
    ref: ref ?? null,
    class: roadClass,
    link: link === true,
    max_speed_kmh: maxSpeed ?? null,
    one_way: oneWay ?? null,
    region: partOfPortugal(middle[1], middle[0]),
    geometry: { type: "LineString", coordinates },
  };
}

function locality(line: readonly JsonValue[]): JsonObject | undefined {
  const [id, name, kind, localityClass, municipality, district, municipalSeat, districtSeat, population, wikidata, longitude, latitude] = line;
  if (!isJsonString(id) || !isJsonString(name) || !isJsonString(kind) || !isJsonNumber(longitude) || !isJsonNumber(latitude)) return undefined;
  return {
    id,
    name,
    kind,
    class: localityClass ?? null,
    municipality: municipality ?? null,
    district: district ?? null,
    municipal_seat: municipalSeat === true,
    district_seat: districtSeat === true,
    population: population ?? null,
    wikidata: wikidata ?? null,
    region: partOfPortugal(latitude, longitude),
    latitude,
    longitude,
  };
}

/** One release's roads or localities of Portugal, one row each, keyed by the ID Overture keeps from one release to the next. */
export class OvertureTransformer {
  readonly id = "overture-parquet";
  readonly version = "1";

  transform(body: ReadableStream<Uint8Array>, context: TransformContext): StreamingTransform {
    const roads = context.feed.config.feed === "roads";
    const productKey = roads ? "roads" : "localities";
    const product: ProductDeclaration = {
      productKey,
      slug: context.feed.slug.replace(/-feed$/, ""),
      title: context.feed.title,
      description: context.feed.description,
      kind: "record",
      role: context.feed.semantics.defaultProductRole,
      schema: roads ? ROADS : LOCALITIES,
      updateMode: "authoritative-snapshot",
      completeness: "complete",
    };
    const seen = new Set<string>();
    let rejected = 0;
    async function* rows(): AsyncGenerator<NormalizedRow> {
      for await (const line of streamNdjson(body, { maxElementBytes: MAX_LINE_BYTES })) {
        if (!isJsonArray(line)) throw new GatekeeperError("An Overture line is malformed", "invalid-response");
        const payload = roads ? road(line) : locality(line);
        const id = payload?.id;
        if (!payload || !isJsonString(id) || seen.has(id)) {
          rejected += 1;
          continue;
        }
        seen.add(id);
        yield { productKey, record: { entityKey: id, payload } };
      }
    }
    return { products: [product], rows: rows(), finish: () => ({ quality: { acceptedRecords: seen.size, rejectedRecords: rejected } }) };
  }
}
