import { describe, expect, it } from "vitest";
import { Compiler } from "../src/compile.ts";
import { digestRegister, digestSubsidies } from "../src/digest.ts";
import type { CouncilThemes, Grantor, GrantorRecipients, Home, SearchShard, Subsidy } from "../src/format.ts";
import { kindOf } from "../src/kind.ts";
import { recipientOf } from "../src/recipient.ts";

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
  compiler.addYear(2024, digestSubsidies([give({}), give({ amount: 0.2 }), give({ recipientTaxId: "500000930", recipient: "TALHO SILVA, LDA", amount: 5 })]));
  compiler.addYear(
    2025,
    digestSubsidies([
      give({ recipient: "ASSOCIAÇÃO DOS BOMBEIROS", purpose: null }),
      give({ grantorTaxId: "504441434", grantor: "FUNDO DE CONTRAGARANTIA MÚTUO", recipient: "ASSOCIAÇÃO DOS BOMBEIROS", amount: 1_000_000 }),
    ]),
  );
  return new Map(compiler.files([], "2026-12-26T00:00:00.000Z"));
}

describe("Compiler", () => {
  const files = compiled();
  function file<Content>(path: string): Content {
    // SAFETY: the compiler writes each path with the type format.ts gives it, which each caller names.
    return files.get(path) as Content;
  }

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

  it("shares out what a council gave by what it was for, year by year", () => {
    const themes = file<CouncilThemes>("c/502173653.json");
    expect(themes.years).toEqual({ 2024: { bombeiros: [["501128930", 100.3, 2]], economia: [["500000930", 5, 1]] }, 2025: { bombeiros: [["501128930", 100.1, 1]] } });
    expect(themes.names["501128930"]).toBe("ASSOCIAÇÃO DOS BOMBEIROS");
    expect(files.has("c/504441434.json")).toBe(false);
  });

  it("files a recipient under each word of its name", () => {
    expect(file<SearchShard>("s/bom.json").recipients.map((summary) => summary[0])).toEqual(["501128930"]);
    expect(files.has("s/dos.json")).toBe(true);
    expect(files.has("s/bombe.json")).toBe(false);
  });
});

describe("the register of contracts", () => {
  it("makes an organisation that only won contracts findable, after those given money, and no person", () => {
    const compiler = new Compiler();
    compiler.addYear(2025, digestSubsidies([give({ recipient: "Talho Silva, Lda" })]));
    compiler.addRegister(
      digestRegister([
        { nifEntidade: "500000931", desigEntidade: "Talho Costa, Lda", totAdjudicatario: 2, totValorContratIni: 9_000 },
        { nifEntidade: "201128930", desigEntidade: "Talho de Uma Pessoa", totAdjudicatario: 2, totValorContratIni: 9_000 },
        { nifEntidade: "500000932", desigEntidade: "Talho Sem Contratos", totAdjudicatario: 0, totValorContratIni: 0 },
      ]),
    );
    const files = new Map(compiler.files([], "2026-12-26T00:00:00.000Z"));
    // SAFETY: format.ts gives these two paths these types.
    const found = files.get("s/tal.json") as SearchShard;
    expect(found.recipients).toEqual([
      ["501128930", "Talho Silva, Lda", 100.1, 1, "company"],
      ["500000931", "Talho Costa, Lda", 0, 0, "company", [2, 9_000]],
    ]);
    expect(files.get("home.json")).toMatchObject({ recipients: 1 });
  });
});

describe("recipientOf", () => {
  const entity = { nifEntidade: "501128930", desigEntidade: "Bombeiros", totAdjudicatario: 3, totValorContratIni: 900 };

  it("puts the lists together under the latest name, with guarantees and contracts apart", () => {
    const lists = [
      { year: 2024, rows: [give({})] },
      { year: 2025, rows: [give({ grantorTaxId: "504441434", amount: 1_000_000 }), give({ recipient: "ASSOCIAÇÃO DOS BOMBEIROS ", purpose: null })] },
      { year: 2026, rows: [] },
    ];
    const row = { grantor: "502173653", grantorName: "Município de Torres Vedras", amount: 100.1, decided: "2021-01-05" };
    expect(recipientOf(lists, entity)).toEqual({
      name: "ASSOCIAÇÃO DOS BOMBEIROS",
      kind: "association",
      rows: [
        { year: 2024, ...row, purpose: "Apoio" },
        { year: 2025, ...row, purpose: null },
      ],
      guarantees: [1, 1_000_000],
      contracts: [3, 900],
    });
  });

  it("knows an organisation that only won contracts, and never a person", () => {
    expect(recipientOf([], entity)).toMatchObject({ name: "Bombeiros", rows: [], contracts: [3, 900] });
    expect(recipientOf([], { ...entity, nifEntidade: "201128930" })).toBeUndefined();
    expect(recipientOf([], undefined)).toBeUndefined();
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

describe("the digest of a list", () => {
  it("adds up what a giver gave each organisation and keeps the last name of both", () => {
    const digest = digestSubsidies([give({ amount: 1 }), give({ recipient: " Bombeiros ", grantor: "CM Torres Vedras", amount: 2 })]);
    expect(digest).toEqual({
      recipients: [["501128930", "Bombeiros"]],
      grantors: [{ nif: "502173653", name: "CM Torres Vedras", given: [["501128930", 3, 2]], themes: [["bombeiros", "501128930", 1, 1]] }],
    });
  });

  it("leaves the people in the register out of what is published", () => {
    expect(digestRegister([{ nifEntidade: "212345678", desigEntidade: "Uma Pessoa", totAdjudicatario: 3, totValorContratIni: 10 }])).toEqual([]);
  });
});
