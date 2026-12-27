import { GatekeeperError, field, isJsonArray, isJsonNumber, isJsonObject, isJsonString, streamJsonArray } from "#/index";
import type { CanonicalRecord, CanonicalSchema, JsonObject, JsonValue, NormalizedRow, StreamingTransform, StreamingTransformer, TransformContext } from "#/index";
import { gtfsZipEntries } from "#/formats/gtfs/zip";
import { isOrganisation, namesPerson } from "#/recipients";

/** The largest year so far, 2025, inflates to 699 MiB. */
const MAX_YEAR_BYTES = 1024 * 1024 * 1024;

const SCHEMA: CanonicalSchema = {
  fields: [
    field("contractId", "identifier", false),
    field("winnerTaxId", "identifier", false),
    field("winner", "string", false),
    field("winners", "number", false),
    field("buyerTaxId", "identifier", true),
    field("buyer", "string", true),
    field("buyers", "number", false),
    field("object", "string", true),
    field("contractType", "string", true),
    field("procedure", "category", true),
    field("legalBasis", "string", true),
    field("regime", "category", true),
    field("bidders", "number", true),
    field("cpv", "identifier", true),
    field("cpvDescription", "string", true),
    field("price", "number", true, "EUR"),
    field("basePrice", "number", true, "EUR"),
    field("signedDate", "date", true),
    field("publishedDate", "date", true),
  ],
};

/** Nearly every contract cites the Código dos Contratos Públicos: its name is left out, so that a year fits in what a feed may send. */
const OF_THE_CODE = / do Código dos Contratos Públicos$/;
const THE_CODE = /^Código dos Contratos Públicos,? /;

/**
 * A year of Portal BASE's contracts, from IMPIC's ZIP to one record per contract and organisation that won it.
 *
 * A contract won together is one record for each winner, with the whole price on each: `winners` says how many share
 * it. The records are kept in id order, and the winner's tax number leads the id, so one company's contracts are read
 * together (`idPrefix`).
 */
export class ContractsTransformer implements StreamingTransformer {
  readonly id = "impic-contracts-v1";
  readonly version = "2";

  async transform(body: ReadableStream<Uint8Array>, context: TransformContext): Promise<StreamingTransform> {
    const slug = context.feed.config.productSlug;
    const year = /-(\d{4})$/.exec(slug ?? "")?.[1];
    if (!slug || !year) throw new Error("IMPIC contracts require a productSlug that ends in their year");
    let accepted = 0;
    let rejected = 0;

    async function* rows(): AsyncGenerator<NormalizedRow> {
      let found = false;
      for await (const entry of gtfsZipEntries(body, new Set([`contratos${year}.json`]), { maximumEntryBytes: MAX_YEAR_BYTES })) {
        found = true;
        for await (const contract of streamJsonArray(byteStream(entry.chunks), []).elements) {
          const records = isJsonObject(contract) ? recordsOf(contract) : undefined;
          if (!records) {
            rejected += 1;
            continue;
          }
          for (const record of records) {
            accepted += 1;
            yield { productKey: "contracts", record };
          }
        }
      }
      if (!found) throw new GatekeeperError(`IMPIC's archive has no contratos${year}.json`, "invalid-response");
    }

    return {
      products: [
        {
          productKey: "contracts",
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

function byteStream(chunks: AsyncIterable<Uint8Array>): ReadableStream<Uint8Array> {
  const iterator = chunks[Symbol.asyncIterator]();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await iterator.next();
      if (next.done) controller.close();
      else controller.enqueue(next.value);
    },
    async cancel() {
      await iterator.return?.();
    },
  });
}

/** One record per organisation that won the contract, none when only people did; undefined when it has no number to go by. */
function recordsOf(contract: JsonObject): CanonicalRecord[] | undefined {
  const contractId = text(contract.idcontrato);
  if (!contractId || !/^\d+$/.test(contractId)) return undefined;
  const winners = parties(contract.adjudicatarios);
  const buyers = parties(contract.adjudicante);
  const object = text(contract.objectoContrato);
  const mainCpv = isJsonArray(contract.CPV) ? contract.CPV.find(isJsonObject) : undefined;
  const price = contract.precoContratual;
  const basePrice = contract.precoBaseProcedimento;
  const bidders = isJsonArray(contract.concorrentes) ? new Set(contract.concorrentes.filter(isJsonString)).size : 0;
  const signedDate = calendarDate(contract.dataCelebracaoContrato);
  const publishedDate = calendarDate(contract.dataPublicacao);
  const dated = signedDate ?? publishedDate;

  // The same winner is sometimes listed twice; those without a number are told apart by name.
  const together = new Set(winners.map(({ taxId, name }) => taxId ?? name)).size;
  const seen = new Set<string>();
  const records: CanonicalRecord[] = [];
  for (const { taxId, name } of winners) {
    if (!taxId || !name || seen.has(taxId) || !isOrganisation(taxId, name)) continue;
    seen.add(taxId);
    const record: CanonicalRecord = {
      entityKey: `${taxId}-${contractId}`,
      payload: {
        contractId,
        winnerTaxId: taxId,
        winner: name,
        winners: together,
        buyerTaxId: buyers[0]?.taxId ?? null,
        buyer: buyers[0]?.name ?? null,
        buyers: buyers.length,
        object: object && !namesPerson(object) ? object : null,
        contractType: isJsonArray(contract.tipoContrato) ? contract.tipoContrato.filter(isJsonString).join("; ") || null : null,
        procedure: text(contract.tipoprocedimento),
        legalBasis: text(contract.fundamentacao)?.replace(OF_THE_CODE, "") ?? null,
        regime: text(contract.regime)?.replace(THE_CODE, "") ?? null,
        // An empty list is one nobody filled in, not a procedure without bidders.
        bidders: bidders > 0 ? bidders : null,
        cpv: text(mainCpv?.cpvID),
        cpvDescription: text(mainCpv?.cpvdescricao),
        price: isJsonNumber(price) ? price : null,
        // Zero is how a price nobody set is written.
        basePrice: isJsonNumber(basePrice) && basePrice > 0 ? basePrice : null,
        signedDate,
        publishedDate,
      },
    };
    if (dated !== null) record.eventTime = `${dated}T00:00:00.000Z`;
    records.push(record);
  }
  return records;
}

interface Party {
  /** Null for the "-" IMPIC writes in place of a number: people, and companies from abroad. */
  taxId: string | null;
  name: string | null;
}

function parties(value: JsonValue | undefined): Party[] {
  if (!isJsonArray(value)) return [];
  return value.filter(isJsonObject).map((party) => {
    const taxId = text(party.nifEntContrato);
    return { taxId: taxId && /^\d{9,10}$/.test(taxId) ? taxId : null, name: text(party.descEntContrato) };
  });
}

function text(value: JsonValue | undefined): string | null {
  return (isJsonString(value) && value.trim()) || null;
}

function calendarDate(value: JsonValue | undefined): string | null {
  const date = text(value)?.slice(0, 10) ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date) ? date : null;
}

export const CONTRACTS_TRANSFORMER = new ContractsTransformer();
