import { field, sha256Hex } from "#/index";
import type { CanonicalRecord, CanonicalSchema, JsonObject, NormalizedRow, StreamingTransform, StreamingTransformer, TransformContext } from "#/index";
import { gtfsZipEntries } from "#/formats/gtfs/zip";
import { odsRows, type OdsRow } from "./ods";
import { isOrganisation, namesPerson } from "./recipients";

/** The largest list, 2020's, inflates to 698 MiB. */
const MAX_SHEET_BYTES = 1024 * 1024 * 1024;
/** The title, IGF's notes and the header come first; a list without its header by then has changed shape. */
const MAX_PREAMBLE_ROWS = 40;

const SCHEMA: CanonicalSchema = {
  fields: [
    field("grantorTaxId", "identifier", false),
    field("grantor", "string", false),
    field("recipientTaxId", "identifier", false),
    field("recipient", "string", false),
    field("amount", "number", false, "EUR"),
    field("decisionDate", "date", true),
    field("purpose", "string", true),
    field("legalActType", "string", true),
    field("legalActNumber", "string", true),
    field("legalActDate", "date", true),
  ],
};

/** The header, as every year since 2020 writes it: the columns are read by position once it has matched. */
const HEADER = [/^NIF \(EO\)$/i, /^ENTIDADE OBRIGADA/i, /^NIF \(B\)$/i, /^BENEFICI[ÁA]RIO/i, /^MONTANTE/i, /^DATA DA DECIS[ÃA]O/i, /^FINALIDADE/i, /^FUNDAMENTO LEGAL/i];

/**
 * IGF's yearly list of subsidies, from its OpenDocument sheet to one record per line.
 *
 * A line has no identifier, so its key is a digest of what it says. Some lines are repeated word for word:
 * they are separate payments as far as the list tells, so each is kept, numbered from the second on.
 */
export class SubsidiesTransformer implements StreamingTransformer {
  readonly id = "igf-subsidies-v1";
  readonly version = "1";

  async transform(body: ReadableStream<Uint8Array>, context: TransformContext): Promise<StreamingTransform> {
    const slug = context.feed.config.productSlug;
    if (!slug) throw new Error("IGF subsidies require productSlug");
    let accepted = 0;
    let rejected = 0;

    async function* rows(): AsyncGenerator<NormalizedRow> {
      const seen = new Map<string, number>();
      let preamble = 0;
      let inList = false;
      for await (const entry of gtfsZipEntries(body, new Set(["content.xml"]), { maximumEntryBytes: MAX_SHEET_BYTES })) {
        for await (const row of odsRows(entry.chunks)) {
          if (!inList) {
            inList = HEADER.every((title, column) => title.test(row[column] ?? ""));
            preamble += 1;
            if (!inList && preamble > MAX_PREAMBLE_ROWS) throw new Error("IGF's list does not have the header this reads");
            continue;
          }
          // The header's second line names the parts of the legal basis under empty cells.
          if (!row[0] && !row[2]) continue;
          if (!isOrganisation(row[2] ?? "", row[3] ?? "")) continue;
          const payload = subsidy(row);
          if (!payload) {
            rejected += 1;
            continue;
          }
          // Records are kept in key order: led by the recipient, one organisation's lines are read together (`idPrefix`).
          const digest = `${payload.recipientTaxId}-${(await sha256Hex(JSON.stringify(payload))).slice(0, 24)}`;
          const repeat = (seen.get(digest) ?? 0) + 1;
          seen.set(digest, repeat);
          const record: CanonicalRecord = { entityKey: repeat === 1 ? digest : `${digest}-${repeat}`, payload };
          if (payload.decisionDate !== null) record.eventTime = `${String(payload.decisionDate)}T00:00:00.000Z`;
          accepted += 1;
          yield { productKey: "subsidies", record };
        }
      }
      if (!inList) throw new Error("IGF's list does not have the header this reads");
    }

    return {
      products: [
        {
          productKey: "subsidies",
          slug,
          title: context.feed.title,
          description: context.feed.description,
          role: "reference",
          kind: "record",
          schema: SCHEMA,
          updateMode: "authoritative-snapshot",
          completeness: "complete",
        },
      ],
      rows: rows(),
      finish: () => ({ quality: { acceptedRecords: accepted, rejectedRecords: rejected } }),
    };
  }
}

function subsidy(row: OdsRow): (JsonObject & { recipientTaxId: string }) | undefined {
  const [grantorTaxId, grantor, recipientTaxId, recipient, amountText, decided, purpose, actType, actNumber, actDate] = row;
  const amount = Number(amountText);
  // The number names the giver in addresses and files, so anything but a number is an unreadable line.
  if (!grantorTaxId || !/^\d{9}$/.test(grantorTaxId) || !grantor || !recipientTaxId || !recipient || !amountText || !Number.isFinite(amount)) return undefined;
  return {
    grantorTaxId,
    grantor,
    recipientTaxId,
    recipient,
    // Excel stores cents as binary fractions: 555899.93999999994 is 555 899,94 €.
    amount: Math.round(amount * 100) / 100,
    decisionDate: calendarDate(decided),
    purpose: purpose && !namesPerson(purpose) ? purpose : null,
    legalActType: actType || null,
    legalActNumber: actNumber || null,
    legalActDate: calendarDate(actDate),
  };
}

/** A date cell (`2020-12-21T00:00:00`), or 2021's dates typed as text (`21/12/2020`). */
function calendarDate(value: string | undefined): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:T|$)/.exec(value ?? "");
  const typed = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(value ?? "");
  const date = iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : typed ? `${typed[3]}-${typed[2]}-${typed[1]}` : undefined;
  if (date === undefined) return null;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date) ? date : null;
}

export const SUBSIDIES_TRANSFORMER = new SubsidiesTransformer();
