/**
 * The files the site is made of: `bake.ts` writes them from open-data.pt's API, the pages read them.
 * Rows are arrays, not objects, because there are a million of them.
 */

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

/** `[nif, name, amount, subsidies, kind]` */
export type RecipientSummary = [nif: string, name: string, amount: number, subsidies: number, kind: Kind];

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

/** `[year, grantor NIF, amount, decision date, index in purposes]` */
export type SubsidyRow = [year: number, grantor: string, amount: number, decided: string | null, purpose: number];

export interface Recipient {
  name: string;
  kind: Kind;
  rows: SubsidyRow[];
  /** How many guarantees Fundo de Contragarantia Mútuo gave through it, and their value: not money received. */
  guarantees?: [count: number, amount: number];
  /** Public contracts won since 2012, as IMPIC counts them: how many and their initial value. */
  contracts?: [count: number, amount: number];
}

/** `data/r/<shard>.json` */
export interface RecipientShard {
  purposes: string[];
  recipients: Record<string, Recipient>;
}

/** `data/g/<nif>.json`: the largest recipients of one body, of each kind. */
export interface GrantorRecipients {
  recipients: RecipientSummary[];
  /** How many of each kind there are, listed or not. */
  counts: Record<Kind, number>;
}

/** `data/s/<prefix>.json`: recipients with a word that starts with the prefix, largest first. */
export interface SearchShard {
  /** Whether some were left out for lack of room; a longer prefix then has a file of its own. */
  cut: boolean;
  recipients: RecipientSummary[];
}

export const recipientPath = (nif: string): string => `r/${nif.slice(-3)}.json`;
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
