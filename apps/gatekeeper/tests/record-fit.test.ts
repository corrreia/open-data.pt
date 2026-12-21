import { describe, expect, it } from "vitest";
import {
  MAX_RECORD_BYTES,
  NORMALIZED_PROTOCOL,
  collectNormalized,
  field,
  hashSourceConfig,
  isJsonObject,
  parseJson,
  type CanonicalRecord,
  type JsonObject,
  type JsonValue,
  type ResolvedFeed,
} from "#/index";

const NORMALIZER = { id: "fixture", version: "1" };

/** The frames of one collection whose source holds these records. */
async function collected(records: CanonicalRecord[]): Promise<JsonObject[]> {
  const config = { feed: "things" };
  const configHash = await hashSourceConfig(config);
  const resolved: ResolvedFeed = {
    config,
    configHash,
    resourceKey: "fixture:things:1",
    kind: "things",
    semantics: { domainSubject: "reference", defaultProductRole: "reference" },
  };
  const result = await collectNormalized(
    {
      protocol: NORMALIZED_PROTOCOL,
      slug: "things-feed",
      configHash,
      mode: { kind: "live" },
      limits: { sourceBytes: 1024, outputBytes: 16 * 1024 * 1024, recordBytes: MAX_RECORD_BYTES, records: 100 },
      deadline: new Date(Date.now() + 60_000).toISOString(),
      observedAt: new Date().toISOString(),
    },
    {
      feed: { slug: "things-feed", title: "Things", description: "Things the test reads" },
      normalizer: NORMALIZER,
      resolve: () => resolved,
      source: async () => ({ kind: "body", body: new Uint8Array(), provenance: { sourceUrl: "https://example.test/" }, completeness: "complete" }),
      normalize: {
        kind: "buffered",
        transform: () => ({
          transformer: NORMALIZER,
          products: [
            {
              productKey: "things",
              slug: "things",
              title: "Things",
              description: "Things",
              role: "reference",
              kind: "record",
              schema: { fields: [field("notes", "string", true), field("outline", "geometry", true)] },
              updateMode: "authoritative-snapshot",
              completeness: "complete",
              records,
            },
          ],
          quality: { acceptedRecords: records.length, rejectedRecords: 0 },
        }),
      },
    },
  );
  if (result.kind !== "batch") throw new Error(`Expected a batch, got ${JSON.stringify(result)}`);
  const text = await new Response(result.stream).text();
  return text.trim().split("\n").map(parseJson).filter(isJsonObject);
}

function thing(entityKey: string, payload: JsonObject): CanonicalRecord {
  return { entityKey, payload: { notes: null, outline: null, ...payload } };
}

/** What each record frame carries, by its key. */
function kept(frames: JsonObject[]): Map<JsonValue | undefined, JsonObject> {
  const values = frames.filter((frame) => frame.type === "record").map((frame) => (isJsonObject(frame.value) ? frame.value : {}));
  return new Map(values.map((value) => [value.entityKey, isJsonObject(value.payload) ? value.payload : {}]));
}

/** An outline with a vertex every few centimetres, each up to a centimetre off the line: over a megabyte as written. */
function denseOutline(): JsonObject {
  const ring: number[][] = [];
  for (let step = 0; step < 60_000; step += 1) ring.push([-8 + step / 6_000_000, 39 + (step % 2) * 0.00000009]);
  ring.push([-7.99, 39.01], [-8, 39.01], ring[0]!);
  return { type: "Polygon", coordinates: [ring] };
}

describe("a record too large to store", () => {
  it("has its outline simplified, whatever the outline's field is called, and says to what tolerance", async () => {
    const frames = await collected([thing("dense", { outline: denseOutline() }), thing("small", { outline: { type: "Point", coordinates: [-8, 39] } })]);
    const records = kept(frames);
    expect(records.get("dense")?.simplifiedToMetres).toBe(0.25);
    expect(JSON.stringify(records.get("dense")?.outline).length).toBeLessThan(10_000);
    expect(records.get("small")).not.toHaveProperty("simplifiedToMetres");
    expect(frames.at(-1)).toMatchObject({
      type: "complete",
      quality: { acceptedRecords: 2, rejectedRecords: 0 },
      products: [
        {
          productKey: "things",
          schema: { fields: [{ id: "notes" }, { id: "outline" }, { id: "simplifiedToMetres", name: "simplifiedToMetres", type: "number", nullable: true, unit: "m" }] },
        },
      ],
    });
  });

  it("is left out and counted when simplifying cannot make it fit, and the rows after it still arrive", async () => {
    const frames = await collected([thing("large", { notes: "x".repeat(1_100_000), outline: denseOutline() }), thing("small", { notes: "kept" })]);
    expect([...kept(frames).keys()]).toEqual(["small"]);
    expect(frames.at(-1)).toMatchObject({ type: "complete", quality: { acceptedRecords: 1, rejectedRecords: 1 } });
    expect(frames.at(-1)).not.toHaveProperty("products");
  });

  it("is measured in UTF-8 bytes, not characters, and kept whole up to the limit exactly", async () => {
    const room = MAX_RECORD_BYTES - JSON.stringify(thing("exact", { notes: "" })).length;
    const frames = await collected([
      thing("exact", { notes: "x".repeat(room) }),
      thing("above", { notes: "x".repeat(room + 1) }),
      // 400,000 three-byte characters: well under the limit in characters, 1.2 MB in bytes.
      thing("wide", { notes: "\u3042".repeat(400_000) }),
    ]);
    expect([...kept(frames).keys()]).toEqual(["exact"]);
  });
});
