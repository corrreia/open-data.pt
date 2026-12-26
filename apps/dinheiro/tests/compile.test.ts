import { describe, expect, it } from "vitest";
import { Compiler, type Subsidy } from "../src/compile.ts";
import { type Grantor, type GrantorRecipients, type Home, type RecipientShard, type SearchShard } from "../src/format.ts";
import { kindOf } from "../src/kind.ts";

const give = (over: Partial<Subsidy>): Subsidy => ({
  grantorTaxId: "502173653",
  grantor: "Município de Torres Vedras",
  recipientTaxId: "501128930",
  recipient: "Associação de Bombeiros",
  amount: 100.1,
  decisionDate: "2021-01-05",
  purpose: "Apoio",
  ...over,
});

function compiled() {
  const compiler = new Compiler();
  compiler.addYear(2024, [give({}), give({ amount: 0.2 }), give({ recipientTaxId: "500000930", recipient: "TALHO SILVA, LDA", amount: 5 })]);
  compiler.addYear(2025, [
    give({ recipient: "ASSOCIAÇÃO DOS BOMBEIROS", purpose: null }),
    give({ grantorTaxId: "504441434", grantor: "FUNDO DE CONTRAGARANTIA MÚTUO", recipient: "ASSOCIAÇÃO DOS BOMBEIROS", amount: 1_000_000 }),
  ]);
  compiler.addContracts([{ nifEntidade: "501128930", totAdjudicatario: 3, totValorContratIni: 900 }]);
  return new Map(compiler.files([], "2026-12-26T00:00:00.000Z"));
}

describe("Compiler", () => {
  const files = compiled();
  function file<Content>(path: string): Content {
    // SAFETY: the compiler writes each path with the type format.ts gives it, which each caller names.
    return files.get(path) as Content;
  }

  it("puts recipients that share a file together, with purposes once and the latest name", () => {
    const shard = file<RecipientShard>("r/930.json");
    expect(Object.keys(shard.recipients)).toEqual(expect.arrayContaining(["501128930", "500000930"]));
    expect(shard.purposes).toEqual(["Apoio", ""]);
    expect(shard.recipients["501128930"]).toEqual({
      name: "ASSOCIAÇÃO DOS BOMBEIROS",
      kind: "association",
      rows: [
        [2024, "502173653", 100.1, "2021-01-05", 0],
        [2024, "502173653", 0.2, "2021-01-05", 0],
        [2025, "502173653", 100.1, "2021-01-05", 1],
      ],
      guarantees: [1, 1_000_000],
      contracts: [3, 900],
    });
  });

  it("keeps guarantees out of every total", () => {
    expect(file<Home>("home.json")).toMatchObject({ total: 205.4, subsidies: 4, recipients: 2, byYear: { 2024: 105.3, 2025: 100.1 } });
    const grantors = file<Grantor[]>("grantors.json");
    expect(grantors.find((grantor) => grantor.guarantees)?.total).toBe(1_000_000);
    expect(grantors.find((grantor) => grantor.municipality)).toMatchObject({ total: 205.4, associations: 200.4, recipients: 2 });
  });

  it("lists a grantor's recipients largest first and counts them by kind", () => {
    const given = file<GrantorRecipients>("g/502173653.json");
    expect(given.recipients.map((summary) => summary[2])).toEqual([200.4, 5]);
    expect(given.counts).toEqual({ association: 1, company: 1, other: 0 });
  });

  it("files a recipient under each word of its name", () => {
    expect(file<SearchShard>("s/bom.json").recipients.map((summary) => summary[0])).toEqual(["501128930"]);
    expect(files.has("s/dos.json")).toBe(true);
    expect(files.has("s/bombe.json")).toBe(false);
  });
});

describe("kindOf", () => {
  it.each([
    ["SPORT CLUBE UNIÃO TORREENSE", "association"],
    ["Clube de Campo, Lda.", "company"],
    ["COMPANHIA CARRIS DE FERRO DE LISBOA, E.M., S.A.", "company"],
    ["SANTA CASA DA MISERICÓRDIA DE CASCAIS", "association"],
    ["UNIVERSIDADE DO MINHO", "other"],
  ])("%s is %s", (name, kind) => {
    expect(kindOf(name)).toBe(kind);
  });
});
