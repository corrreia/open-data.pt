import {
  MAX_RECORD_BYTES,
  isJsonObject,
  type CanonicalField,
  type CanonicalRecord,
  type CanonicalSchema,
  type JsonObject,
  type ProductDeclaration,
  type StreamingSummary,
} from "@open-data-pt/contract";
import { simplifyGeometry } from "./simplify";

/**
 * How far an outline too large to store may be simplified, tried in turn, in
 * metres: the first that fits is kept. Some registers digitise a boundary at a
 * vertex every few centimetres (a 10,566 ha parcel of the land-use charter has
 * 223,686); a quarter of a metre takes that to 13,199 and changes its area by
 * less than a thousandth of a percent.
 */
const SIMPLIFY_METRES = [0.25, 0.5, 1];

/** The field a simplified record carries: the tolerance its outline was simplified to. */
const SIMPLIFIED: CanonicalField = { id: "simplifiedToMetres", name: "simplifiedToMetres", type: "number", nullable: true, unit: "m" };

interface ProductFit {
  schema: CanonicalSchema;
  /** The payload fields that hold an outline. */
  outlines: string[];
  simplified: boolean;
}

/**
 * Holds every record of one collection, whatever format it was read from, to
 * MAX_RECORD_BYTES. One too large has its outlines simplified; one that still
 * does not fit at a metre is left out and counted as rejected, which makes the
 * product partial and so unable to retract what it did not carry. One large
 * record never fails the rest of its feed.
 */
export class RecordFitter {
  private readonly products: Map<string, ProductFit>;
  private readonly slug: string;
  private leftOut = 0;

  constructor(slug: string, products: readonly ProductDeclaration[]) {
    this.slug = slug;
    this.products = new Map(
      products.map(({ productKey, schema }) => [
        productKey,
        { schema, outlines: schema.fields.filter((field) => field.type === "geometry").map((field) => field.name), simplified: false },
      ]),
    );
  }

  /** The record as JSON within the limit, or nothing when it cannot be made to fit. */
  encode(productKey: string, record: CanonicalRecord): string | undefined {
    const whole = JSON.stringify(record);
    if (fits(whole)) return whole;
    const product = this.products.get(productKey);
    const outlines = (product?.outlines ?? []).filter((name) => isJsonObject(record.payload[name]));
    if (product && outlines.length > 0) {
      for (const metres of SIMPLIFY_METRES) {
        const payload: JsonObject = { ...record.payload, [SIMPLIFIED.name]: metres };
        for (const name of outlines) {
          const outline = payload[name];
          if (isJsonObject(outline)) payload[name] = simplifyGeometry(outline, metres);
        }
        const simpler = JSON.stringify({ ...record, payload });
        if (!fits(simpler)) continue;
        product.simplified = true;
        return simpler;
      }
    }
    this.leftOut += 1;
    console.warn(JSON.stringify({ event: "record_left_out", feed: this.slug, product: productKey, entity: record.entityKey, limit: MAX_RECORD_BYTES }));
    return undefined;
  }

  /** The normalizer's summary, with the records left out here counted and the tolerance declared where some record carries it. */
  settle(summary: StreamingSummary): StreamingSummary {
    const { acceptedRecords, rejectedRecords } = summary.quality;
    const settled: StreamingSummary = {
      ...summary,
      quality: { ...summary.quality, acceptedRecords: acceptedRecords - this.leftOut, rejectedRecords: rejectedRecords + this.leftOut },
    };
    const products = [...(summary.products ?? [])];
    // Declared only when some outline needed it: a field every record leaves empty says nothing.
    for (const [productKey, { schema, simplified }] of this.products) {
      if (!simplified) continue;
      const index = products.findIndex((product) => product.productKey === productKey);
      const final = products[index] ?? { productKey };
      const declared = { ...final, schema: { fields: [...(final.schema ?? schema).fields, SIMPLIFIED] } };
      if (index < 0) products.push(declared);
      else products[index] = declared;
    }
    if (products.length > 0) settled.products = products;
    return settled;
  }
}

/**
 * Whether encoded JSON is within the limit in UTF-8 bytes. A string is at most
 * three bytes a UTF-16 unit, so only one near the limit is measured exactly.
 */
function fits(encoded: string): boolean {
  return encoded.length * 3 <= MAX_RECORD_BYTES || new TextEncoder().encode(encoded).byteLength <= MAX_RECORD_BYTES;
}
