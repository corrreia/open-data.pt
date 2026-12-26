import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { NormalizedRow, TransformContext } from "#/index";
import { odsRows, type OdsRow } from "../ods";
import { isOrganisation, namesPerson } from "../recipients";
import { SUBSIDIES_TRANSFORMER } from "../subsidies";

const NUMBER = (value: string) => `<table:table-cell office:value-type="float" office:value="${value}" table:style-name="ce1"><text:p>shown</text:p></table:table-cell>`;
const DATE = (value: string) => `<table:table-cell office:value-type="date" office:date-value="${value}T00:00:00"><text:p>shown</text:p></table:table-cell>`;
const TEXT = (value: string) => `<table:table-cell office:value-type="string"><text:p>${value}</text:p></table:table-cell>`;
const ROW = (...cells: string[]) => `<table:table-row table:style-name="ro1">${cells.join("")}<table:table-cell table:number-columns-repeated="16374"/></table:table-row>`;
const HEADER = ROW(...["NIF (EO)", "ENTIDADE OBRIGADA (EO)", "NIF (B)", "BENEFICIÁRIO (B)", "MONTANTE TRANSFERIDO", "DATA DA DECISÃO", "FINALIDADE", "FUNDAMENTO LEGAL"].map(TEXT));
const PARTS = ROW('<table:table-cell table:number-columns-repeated="7"/>', TEXT("TIPO DE ATO"), TEXT("N.º"), TEXT("DATA"));

const line = (nif: string, name: string, amount = "555899.93999999994", decided = DATE("2020-12-21")) =>
  ROW(
    NUMBER("502173653"),
    TEXT("Município de Torres Vedras"),
    NUMBER(nif),
    TEXT(name),
    NUMBER(amount),
    decided,
    TEXT("Obras &amp; equipamento"),
    TEXT("Lei"),
    NUMBER("75"),
    DATE("2013-09-12"),
  );

function sheet(...rows: string[]): string {
  return `<?xml version="1.0"?><office:document-content><table:table table:name="L"><table:table-column/>${rows.join("")}</table:table></office:document-content>`;
}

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
function archive(xml: string): Uint8Array {
  const data = new TextEncoder().encode(xml);
  const compressed = deflateRawSync(data);
  const name = new TextEncoder().encode("content.xml");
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
    slug: "igf-public-subsidies-2020-feed",
    title: "Public subsidies in 2020",
    description: "d",
    config: { productSlug: "igf-public-subsidies-2020" },
    semantics: { domainSubject: "reference", defaultProductRole: "reference" },
  },
  observedAt: "2026-12-26T10:00:00.000Z",
};

async function read(xml: string, size = 7) {
  const transform = await SUBSIDIES_TRANSFORMER.transform(chunked(archive(xml), size), CONTEXT);
  const rows: NormalizedRow[] = [];
  for await (const row of transform.rows) rows.push(row);
  return { records: rows.flatMap((row) => ("record" in row ? [row.record] : [])), summary: await transform.finish() };
}

async function rowsOf(xml: string, size: number): Promise<OdsRow[]> {
  const rows: OdsRow[] = [];
  for await (const row of odsRows(chunked(new TextEncoder().encode(xml), size))) rows.push(row);
  return rows;
}

describe("OpenDocument rows", () => {
  const xml = sheet(
    ROW(NUMBER("12.5"), DATE("2020-01-02"), TEXT("Pão &lt;e&gt; vinho&#x20;&#233;")),
    ROW(
      '<table:table-cell table:number-columns-repeated="2"/>',
      '<table:table-cell><office:annotation><text:p>nota</text:p></office:annotation><text:p>um<text:s text:c="3"/>dois</text:p><text:p>três</text:p></table:table-cell>',
    ),
    ROW(),
  );

  it.each([1, 7, 4096])("reads stored values, text, gaps and entities in %i-byte chunks", async (size) => {
    expect(await rowsOf(xml, size)).toEqual([
      ["12.5", "2020-01-02T00:00:00", "Pão <e> vinho é"],
      ["", "", "um dois três"],
    ]);
  });

  it("refuses a sheet that ends inside a row", async () => {
    await expect(rowsOf(xml.slice(0, xml.lastIndexOf("</table:table-row>")), 64)).rejects.toThrow("middle of a row");
  });
});

describe("IGF subsidies", () => {
  it("keeps organisations, rounds binary cents and keys each line by what it says", async () => {
    const club = line("501128930", "Associação de Bombeiros");
    const { records, summary } = await read(sheet(ROW(TEXT("Notas:")), HEADER, PARTS, club, line("218237057", "UMA PESSOA"), club));
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({
      eventTime: "2020-12-21T00:00:00.000Z",
      payload: {
        grantorTaxId: "502173653",
        recipientTaxId: "501128930",
        amount: 555899.94,
        decisionDate: "2020-12-21",
        purpose: "Obras & equipamento",
        legalActNumber: "75",
        legalActDate: "2013-09-12",
      },
    });
    expect(records[0]?.entityKey).toMatch(/^\d{9}-[0-9a-f]{24}$/);
    expect(records[1]?.entityKey).toBe(`${records[0]?.entityKey}-2`);
    expect(JSON.stringify(records)).not.toContain("PESSOA");
    expect(summary.quality).toEqual({ acceptedRecords: 2, rejectedRecords: 0 });
  });

  it("reads 2021's typed dates, leaves an impossible one out and counts an unreadable amount", async () => {
    const { records, summary } = await read(
      sheet(HEADER, PARTS, line("501128930", "A", "1", TEXT("06/12/2021")), line("501128930", "B", "1", TEXT("31/02/2021")), line("501128930", "C", "")),
      4096,
    );
    expect(records.map((record) => record.payload.decisionDate)).toEqual(["2021-12-06", null]);
    expect(summary.quality).toEqual({ acceptedRecords: 2, rejectedRecords: 1 });
  });

  it("knows a purpose that names the person helped", () => {
    expect(["Assegurar à utente Ana Lopes uma ocupação", "Apoio à atleta Maria da Silva"].map(namesPerson)).toEqual([true, true]);
    expect(["Obras no jardim", "Apoio a atletas de Torres Vedras", "Igreja do Senhor Santo Cristo"].map(namesPerson)).toEqual([false, false, false]);
  });

  it("rejects a line whose giver is not a tax number", async () => {
    const { records, summary } = await read(sheet(HEADER, PARTS, line("501128930", "A").replace("502173653", "../../package")), 4096);
    expect(records).toEqual([]);
    expect(summary.quality.rejectedRecords).toBe(1);
  });

  it("refuses a list whose header is not the one it reads", async () => {
    await expect(read(sheet(ROW(TEXT("NIF"), TEXT("Nome")), line("501128930", "A")), 4096)).rejects.toThrow("header");
  });
});

describe("who is served", () => {
  it.each([
    ["501128930", "ASSOCIAÇÃO DE BOMBEIROS", true],
    ["680017763", "SERVIÇOS MUNICIPALIZADOS", true],
    ["720005310", "FUNDO DE INVESTIMENTO", true],
    ["980141877", "VISIONLAB SUCURSAL", true],
    ["901930504", "CLUBE DE ATLETISMO DOS AMIGOS", true],
    ["902093959", "Condomínio do prédio sito na Rua do Clube", false],
    ["900719478", "VENANCIO SILVA HERDEIROS", false],
    ["900083204", "M ANGELA BATISTA", false],
    ["218237057", "RUI", false],
    ["123456789", "ANA", false],
    ["301234567", "EVA", false],
    ["454532164", "ELENA", false],
    ["747027650", "MARIA IRENE", false],
    ["706538501", "ELPIDIO E HERDEIROS", false],
    ["815612087", "JOÃO PAULO", false],
    ["E-4623956", "Associação de Sandra Treija", false],
  ])("%s %s: %s", (taxId, name, served) => {
    expect(isOrganisation(taxId, name)).toBe(served);
  });
});
