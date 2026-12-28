import type { Terms } from "./sums.ts";

export interface Settings extends Terms {
  /** The rate someone chose; null follows INE's. */
  rate: number | null;
}

export const INCOME = { min: 500, max: 6000 };
export const YEARS = [20, 30, 35, 40];
export const DEPOSITS = [10, 20, 30];
const START: Settings = { income: 1300, share: 1, years: 30, deposit: 10, rate: null };

/** Reads settings as `written` wrote them, keeping the starting value of whatever is missing or out of bounds. */
export function settingsFrom(text: string): Settings {
  const given = new URLSearchParams(text);
  const pick = (name: keyof Settings, fits: (value: number) => boolean): number | null => {
    const value = given.get(name);
    return value !== null && value !== "" && fits(Number(value)) ? Number(value) : null;
  };
  return {
    income: pick("income", (value) => value >= INCOME.min && value <= INCOME.max) ?? START.income,
    share: pick("share", (value) => [0, 1, 2].includes(value)) ?? START.share,
    years: pick("years", (value) => YEARS.includes(value)) ?? START.years,
    deposit: pick("deposit", (value) => DEPOSITS.includes(value)) ?? START.deposit,
    rate: pick("rate", (value) => value >= 1 && value <= 6),
  };
}

export function written(settings: Settings): string {
  const { income, share, years, deposit, rate } = settings;
  const text = new URLSearchParams({ income: String(income), share: String(share), years: String(years), deposit: String(deposit) });
  if (rate !== null) text.set("rate", String(rate));
  return text.toString();
}
