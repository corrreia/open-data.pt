import { describe, expect, it } from "vitest";
import { digestSubsidies } from "../src/digest.ts";
import type { Contract } from "../src/format.ts";
import { digestContracts, type Signals, signalsOf } from "../src/signals.ts";

const COUNCIL = "502173653";
let made = 0;
const contract = (over: Partial<Contract>): Contract => ({
  contractId: String((made += 1)),
  winnerTaxId: "500000930",
  winner: "Talho, Lda",
  winners: 1,
  buyerTaxId: COUNCIL,
  buyer: "Município de Torres Vedras",
  buyers: 1,
  object: "Carnes",
  contractType: "Aquisição de bens móveis",
  procedure: "Ajuste Direto Regime Geral",
  legalBasis: "Artigo 20.º, n.º 1, alínea d)",
  regime: "( DL 111-B/2017 )",
  bidders: null,
  price: 1_000,
  basePrice: 1_000,
  signedDate: "2025-04-03",
  publishedDate: "2025-04-04",
  ...over,
});

const works = { contractType: "Empreitadas de obras públicas", legalBasis: "Artigo 19.º, alínea d)" };

function signals(...contracts: Contract[]): Signals {
  const digest = digestContracts(contracts);
  if (!digest) throw new Error("no digest");
  const given = digestSubsidies([
    { grantorTaxId: COUNCIL, grantor: "Município de Torres Vedras", recipientTaxId: "503393800", recipient: "Académico", amount: 30_000, decisionDate: null, purpose: null },
    { grantorTaxId: "501280740", grantor: "Outra Câmara", recipientTaxId: "500000930", recipient: "Talho, Lda", amount: 90_000, decisionDate: null, purpose: null },
  ]);
  return signalsOf(COUNCIL, new Map([[2025, digest]]), new Map([[2025, given]]));
}

const above = (over: Partial<Contract>): (number | undefined)[] => signals(contract(over)).above.map(({ limit }) => limit);

describe("contracts above the limit", () => {
  it("holds each contract to the law of its time and to what it was for", () => {
    expect(above({ price: 59_500 })).toEqual([20_000]);
    expect(above({ price: 32_000, ...works })).toEqual([30_000]);
    expect(above({ price: 59_500, regime: "(DL 18/2008)", legalBasis: "Artigo 20.º, n.º 1, alínea a)" })).toEqual([]);
    expect(above({ price: 78_108, regime: "(DL 18/2008)", legalBasis: "Artigo 20.º, n.º 1, alínea a)" })).toEqual([75_000]);
    expect(above({ price: 59_500, procedure: "Consulta Prévia", legalBasis: "Artigo 20.º, n.º 1, alínea c)" })).toEqual([]);
    expect(above({ price: 59_500, regime: "(DL n.º 177/2026, de 04/09)", signedDate: "2026-11-02" })).toEqual([]);
  });

  it("gives a contract signed after the law changed the higher limit, whatever law it names", () => {
    expect(above({ price: 34_000, signedDate: "2026-12-01" })).toEqual([]);
    expect(above({ price: 34_000, signedDate: "2026-09-30" })).toEqual([20_000]);
  });

  it("leaves out what had no limit or one of its own", () => {
    expect(above({ price: 59_500, legalBasis: "Artigo 24.º, n.º 1, alínea e), subalínea iii)" })).toEqual([]);
    expect(above({ price: 59_500, legalBasis: "artigo 3.º n.º 2 do Decreto-Lei n.º 40-A/2026, de 13.02", regime: "Decreto-Lei n.º 40-A/2026" })).toEqual([]);
    expect(above({ price: 59_500, object: "Faixas de gestão de combustível" })).toEqual([]);
    expect(above({ price: 26_935, object: "Desobstrução de linhas de água", signedDate: "2026-02-09" })).toEqual([]);
    expect(above({ price: 26_935, object: "Desobstrução de linhas de água" })).toEqual([20_000]);
  });
});

describe("signalsOf", () => {
  it("lists a company from its third contract next to the limit, and counts them all", () => {
    const near = { price: 19_950 };
    expect(signals(contract(near), contract(near), contract({ price: 18_000 })).next).toEqual({ contracts: 2, checked: 3, companies: [] });
    // The limit itself is not below it, and is no more than it either.
    expect(signals(contract(near), contract(near), contract({ price: 20_000 })).next.contracts).toBe(2);
    expect(signals(contract(near), contract(near), contract(near)).next.companies.map(({ nif, contracts }) => [nif, contracts.length])).toEqual([["500000930", 3]]);
  });

  it("does not take a tender with no list of bidders for one with a single bidder", () => {
    const tender = { procedure: "Concurso público", legalBasis: "Artigo 20.º, n.º 1, alínea b)", price: 707_070 };
    const { alone } = signals(
      contract({ ...tender, bidders: 1, basePrice: 707_070 }),
      contract({ ...tender, bidders: 1, basePrice: 800_000 }),
      contract({ ...tender, bidders: 4 }),
      contract(tender),
    );
    expect(alone.tenders).toBe(3);
    expect(alone.contracts.map(({ full }) => full)).toEqual([true, undefined]);
  });

  it("brings together what this council gave and paid, and nobody else's grants", () => {
    const { both, names } = signals(contract({ winnerTaxId: "503393800", winner: "Académico", price: 25_000 }), contract({ price: 25_000 }));
    expect(both.organisations).toEqual([{ nif: "503393800", given: [1, 30_000], paid: [1, 25_000] }]);
    expect(names["503393800"]).toBe("Académico");
  });

  it("weighs a company's contracts here against all of its contracts", () => {
    const ten = Array.from({ length: 10 }, () => contract({ price: 30_000, legalBasis: null }));
    const elsewhere = (price: number): Contract => contract({ buyerTaxId: "501280740", price });
    expect(signals(...ten, contract({}), elsewhere(20_000)).nearlyAll).toEqual([{ nif: "500000930", here: [11, 301_000], everywhere: [12, 321_000] }]);
    expect(signals(...ten, contract({}), elsewhere(60_000)).nearlyAll).toEqual([]);
  });
});

it("has no digest of a year that does not say what its contracts were based on", () => {
  const { legalBasis: _, ...old } = contract({});
  expect(digestContracts([old])).toBeUndefined();
});
