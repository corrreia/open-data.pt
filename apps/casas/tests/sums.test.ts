import { describe, expect, it } from "vitest";
import { newestRate } from "../src/data.ts";
import { otherHost } from "../src/language.ts";
import { settingsFrom, written } from "../src/settings.ts";
import { budgetOf } from "../src/sums.ts";
import { slugsOf } from "../src/towns.ts";

describe("budgetOf", () => {
  it("is the loan that a third of the income repays, and the deposit on top", () => {
    // 100,000 € over 30 years at 3% cost 421.60 € a month.
    expect(budgetOf({ income: 421.604 * 3, share: 1, years: 30, deposit: 20 }, 3)).toBeCloseTo(125_000, -1);
  });
});

describe("settings", () => {
  it("survive being written in an address", () => {
    const settings = { income: 2150, share: 2, years: 35, deposit: 20, rate: 2.7 };
    expect(settingsFrom(written(settings))).toEqual(settings);
  });

  it("start again where the address says nonsense", () => {
    expect(settingsFrom("income=-4&share=9&years=&deposit=abc&rate=80")).toEqual({ income: 1300, share: 1, years: 30, deposit: 10, rate: null });
  });
});

it("newestRate takes the last month that has a value", () => {
  const point = (month: string, value: number | null) => ({ eventTime: `${month}-01T00:00:00.000Z`, value });
  expect(newestRate([point("2026-10", 3.05), point("2026-12", null), point("2026-11", 3.071)])).toEqual({ value: 3.071, month: "2026-11" });
  expect(newestRate([])).toBeNull();
});

it("otherHost swaps the language, here and on a computer that is building it", () => {
  expect(["casas.open-data.pt", "homes.open-data.pt", "localhost:5173"].map(otherHost)).toEqual(["homes.open-data.pt", "casas.open-data.pt", "homes.localhost:5173"]);
});

it("slugsOf tells apart two towns of the same name", () => {
  const towns = [
    { code: "0806", name: "Lagoa", district: "Faro" },
    { code: "4201", name: "Lagoa", district: "Ilha de São Miguel" },
    { code: "1106", name: "Lisboa", district: "Lisboa" },
  ];
  expect([...slugsOf(towns).values()]).toEqual(["lagoa-faro", "lagoa-ilha-de-sao-miguel", "lisboa"]);
});
