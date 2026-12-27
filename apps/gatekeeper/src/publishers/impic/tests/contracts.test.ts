import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { JsonObject, NormalizedRow, TransformContext } from "#/index";
import { CONTRACTS_TRANSFORMER } from "../contracts";

const party = (nifEntContrato: string, descEntContrato: string): JsonObject => ({ nifEntContrato, descEntContrato, codPaisEntContrato: "PRT" });

const contract = (over: JsonObject = {}): JsonObject => ({
  idcontrato: "12014814",
  tipoContrato: ["Aquisição de serviços"],
  tipoprocedimento: "Ajuste Direto Regime Geral",
  objectoContrato: "Selo de Usabilidade [ouro] ",
  adjudicante: [party("600052737", "Serviços de Ação Social")],
  adjudicatarios: [party("515615021", "XpertGo, Lda")],
  dataPublicacao: "2025-12-04",
  dataCelebracaoContrato: "2026-02-23",
  precoContratual: 9000.5,
  precoBaseProcedimento: 9500,
  fundamentacao: "Artigo 20.º, n.º 1, alínea d) do Código dos Contratos Públicos",
  regime: "Código dos Contratos Públicos ( DL 111-B/2017 )",
  concorrentes: ["515615021-XpertGo, Lda", "500000930-Talho, Lda", "515615021-XpertGo, Lda"],
  CPV: [{ cpvID: "72210000-0", cpvdescricao: "Serviços de programação" }],
  ...over,
});

function chunked(bytes: Uint8Array, size: number): ReadableStream<Uint8Array> {
  let offset = 0;
  return new ReadableStream({
    pull(controller) {
      if (offset >= bytes.byteLength) return controller.close();
      controller.enqueue(bytes.slice(offset, (offset += size)));
    },
  });
}

/** A one-entry archive, with the central directory's first bytes to say where the entries end. */
function archive(file: string, contracts: JsonObject[]): Uint8Array {
  const data = new TextEncoder().encode(JSON.stringify(contracts));
  const compressed = deflateRawSync(data);
  const name = new TextEncoder().encode(file);
  const header = new DataView(new ArrayBuffer(30));
  header.setUint32(0, 0x04034b50, true);
  header.setUint16(8, 8, true);
  header.setUint32(18, compressed.byteLength, true);
  header.setUint32(22, data.byteLength, true);
  header.setUint16(26, name.byteLength, true);
  return Uint8Array.from([...new Uint8Array(header.buffer), ...name, ...compressed, 0x50, 0x4b, 0x01, 0x02]);
}

const CONTEXT: TransformContext = {
  feed: {
    slug: "base-contracts-2026-feed",
    title: "Public contracts of 2026",
    description: "d",
    config: { productSlug: "base-contracts-2026" },
    semantics: { domainSubject: "reference", defaultProductRole: "reference" },
  },
  observedAt: "2026-12-26T10:00:00.000Z",
};

async function read(contracts: JsonObject[], { size = 7, file = "Contratos2026.json" } = {}) {
  const transform = await CONTRACTS_TRANSFORMER.transform(chunked(archive(file, contracts), size), CONTEXT);
  const rows: NormalizedRow[] = [];
  for await (const row of transform.rows) rows.push(row);
  return { records: rows.flatMap((row) => ("record" in row ? [row.record] : [])), summary: await transform.finish() };
}

describe("IMPIC contracts", () => {
  it.each([1, 4096])("reads a contract under its winner's tax number, in %i-byte chunks", async (size) => {
    const { records, summary } = await read([contract()], { size });
    expect(records).toEqual([
      {
        entityKey: "515615021-12014814",
        eventTime: "2026-02-23T00:00:00.000Z",
        payload: {
          contractId: "12014814",
          winnerTaxId: "515615021",
          winner: "XpertGo, Lda",
          winners: 1,
          buyerTaxId: "600052737",
          buyer: "Serviços de Ação Social",
          buyers: 1,
          object: "Selo de Usabilidade [ouro]",
          contractType: "Aquisição de serviços",
          procedure: "Ajuste Direto Regime Geral",
          legalBasis: "Artigo 20.º, n.º 1, alínea d)",
          regime: "( DL 111-B/2017 )",
          bidders: 2,
          cpv: "72210000-0",
          cpvDescription: "Serviços de programação",
          price: 9000.5,
          basePrice: 9500,
          signedDate: "2026-02-23",
          publishedDate: "2025-12-04",
        },
      },
    ]);
    expect(summary.quality).toEqual({ acceptedRecords: 1, rejectedRecords: 0 });
  });

  it("leaves out winners that are people or have no number, and counts them among the winners", async () => {
    const { records, summary } = await read([
      contract({ adjudicatarios: [party("-", "UMA PESSOA")] }),
      contract({
        idcontrato: "2",
        adjudicatarios: [party("218237057", "OUTRA PESSOA"), party("500000930", "Talho, Lda"), party("500000930", "Talho, Lda"), party("515615021", "XpertGo, Lda")],
      }),
      contract({ idcontrato: "3", objectoContrato: "Transporte da utente Ana Lopes" }),
      contract({ idcontrato: "4", adjudicatarios: null }),
    ]);
    expect(records.map((record) => [record.entityKey, record.payload.winners, record.payload.object === null])).toEqual([
      ["500000930-2", 3, false],
      ["515615021-2", 3, false],
      ["515615021-3", 1, true],
    ]);
    expect(JSON.stringify(records)).not.toMatch(/PESSOA|218237057|Ana Lopes/);
    expect(summary.quality.rejectedRecords).toBe(0);
  });

  it("dates an unsigned contract by its publication and rejects one with no number", async () => {
    const { records, summary } = await read([contract({ dataCelebracaoContrato: "", precoContratual: null }), contract({ idcontrato: "../1" })]);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ eventTime: "2025-12-04T00:00:00.000Z", payload: { signedDate: null, price: null } });
    expect(summary.quality.rejectedRecords).toBe(1);
  });

  it("does not take an empty list of bidders or a base price of zero for an answer", async () => {
    const { records } = await read([
      contract({ concorrentes: [], precoBaseProcedimento: 0 }),
      contract({ idcontrato: "2", concorrentes: null, regime: "Decreto-Lei n.º 40-A/2026" }),
    ]);
    expect(records.map(({ payload }) => [payload.bidders, payload.basePrice, payload.regime])).toEqual([
      [null, null, "( DL 111-B/2017 )"],
      [null, 9500, "Decreto-Lei n.º 40-A/2026"],
    ]);
  });

  it("refuses an archive of another year", async () => {
    await expect(read([contract()], { file: "Contratos2025.json" })).rejects.toThrow("contratos2026.json");
  });
});
