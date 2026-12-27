/**
 * The files the site is made of: `bake.ts` writes them from open-data.pt's API, the pages read them.
 * Rows are arrays, not objects, because there are a million of them.
 */

import type { Theme } from "./theme.ts";

/** What a name says an organisation is. Nobody publishes it by tax number, so the pages say it is read from the name. */
export type Kind = "association" | "company" | "other";

export type YearAmounts = Record<string, number>;

/** One body that gave money, as every page needs it. */
export interface Grantor {
  nif: string;
  name: string;
  /** What it reports is guarantees on loans: shown on its own page, and in no total. */
  guarantees?: true;
  municipality?: true;
  total: number;
  /** The part of `total` that went to associations and foundations. */
  associations: number;
  subsidies: number;
  recipients: number;
  byYear: YearAmounts;
}

/** How many contracts, and what they came to. */
export type Contracts = [count: number, amount: number];

/** `[nif, name, amount, subsidies, kind, contracts]`: the contracts only where the search needs them. */
export type RecipientSummary = [nif: string, name: string, amount: number, subsidies: number, kind: Kind, contracts?: Contracts];

/** `data/home.json` */
export interface Home {
  bakedAt: string;
  sources: Source[];
  years: number[];
  byYear: YearAmounts;
  total: number;
  subsidies: number;
  recipients: number;
}

/** One product of open-data.pt that the files were made from. */
export interface Source {
  product: string;
  title: string;
  attribution: string;
  licence: string;
  rows: number;
  updatedAt: string;
}

/** One row of `igf-public-subsidies-<year>`, as open-data.pt serves it. */
export interface Subsidy {
  grantorTaxId: string;
  grantor: string;
  recipientTaxId: string;
  recipient: string;
  amount: number;
  decisionDate: string | null;
  purpose: string | null;
}

/** One row of `base-procurement-entities`. */
export interface ProcurementEntity {
  nifEntidade: string;
  desigEntidade: string;
  totAdjudicatario: number;
  totValorContratIni: number;
}

export const PROCUREMENT = "base-procurement-entities";

/** One row of `base-contracts-<year>`: a contract, once for each organisation that won it. */
export interface Contract {
  contractId: string;
  winnerTaxId: string;
  winner: string;
  /** How many won it together; the price is the whole contract's. */
  winners: number;
  buyerTaxId: string | null;
  buyer: string | null;
  buyers: number;
  object: string | null;
  contractType: string | null;
  procedure: string | null;
  /** The article it was awarded under. This and the next two are missing from a year collected before they were served. */
  legalBasis?: string | null;
  /** The law it followed, as the buyer named it. */
  regime?: string | null;
  bidders?: number | null;
  price: number | null;
  /** The most the buyer said it would pay. */
  basePrice?: number | null;
  signedDate: string | null;
  publishedDate: string | null;
}

/** The years whose contracts are served one by one, newest first. Add a year with its feed. */
export const CONTRACT_YEARS = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015];
export const contractList = (year: number): string => `base-contracts-${year}`;

/** Tax numbers that only organisations have. Others may be a person's, and IMPIC's register names people too. */
const ORGANISATION = /^(?:5\d{8}|6\d{8}|7[12789]\d{7}|9[89]\d{7})$/;

/** The contracts IMPIC's register counts for an organisation; undefined for a person, or when it won none. */
export function contractsWon(entity: ProcurementEntity): Contracts | undefined {
  if (entity.totAdjudicatario <= 0 || !ORGANISATION.test(entity.nifEntidade)) return undefined;
  return [entity.totAdjudicatario, cents(entity.totValorContratIni)];
}

/** The year of a list of subsidies, or undefined for another product. */
export function listYear(slug: string): number | undefined {
  const year = /^igf-public-subsidies-(\d{4})$/.exec(slug)?.[1];
  return year === undefined ? undefined : Number(year);
}

/**
 * Fundo de Contragarantia Mútuo reports the guarantees it gives on bank loans, thousands of them word for
 * word the same, dated 1998. No money changes hands unless a loan fails, so they are not added to anything.
 */
export const GUARANTEE_FUND = "504441434";

export const cents = (amount: number): number => Math.round(amount * 100) / 100;

/** `data/g/<nif>.json`: the largest recipients of one body, of each kind. */
export interface GrantorRecipients {
  recipients: RecipientSummary[];
  /** How many of each kind there are, listed or not. */
  counts: Record<Kind, number>;
}

/** `data/s/<prefix>.json`: organisations with a word that starts with the prefix, largest first. */
export interface SearchShard {
  /** Whether some were left out for lack of room; a longer prefix then has a file of its own. */
  cut: boolean;
  recipients: RecipientSummary[];
}

/** `data/c/<nif>.json`: who a council gave to in each year, by what it was for, largest first. */
export interface CouncilThemes {
  names: Record<string, string>;
  years: Record<string, Partial<Record<Theme, [recipient: string, amount: number, subsidies: number][]>>>;
}

export const councilPath = (nif: string): string => `c/${nif}.json`;
export const isCouncil = (name: string): boolean => /^(municipio|camara municipal) d/.test(plain(name));
export const grantorPath = (nif: string): string => `g/${nif}.json`;
export const searchPath = (prefix: string): string => `s/${prefix}.json`;

/** The two lengths of prefix that have files: every word by its first three letters, and the crowded ones by five. */
export const SHORT_PREFIX = 3;
export const LONG_PREFIX = 5;

/** A name as it is compared: no accents, no punctuation, lower case. */
export function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** The tax number asked for, when that is what was typed: nine digits, or the ten that a few lines have by mistake. */
export function askedNif(query: string): string | undefined {
  return /^\d{9,10}$/.exec(query.replace(/\s/g, ""))?.[0];
}

/** The words of a name that can be searched for. */
export function words(text: string): string[] {
  return plain(text)
    .split(" ")
    .filter((word) => word.length >= SHORT_PREFIX);
}
