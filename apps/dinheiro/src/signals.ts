/**
 * What is out of the ordinary in the contracts of one council: five questions with a plain rule each, and every contract
 * that answers them. None says that anything wrong was done, and no organisation is given a score.
 *
 * `bake.ts` digests each year of contracts as it does the lists of subsidies, and `signalsOf` puts the years together.
 */
import type { SubsidyDigest } from "./digest.ts";
import { cents, type Contract, type Contracts } from "./format.ts";

/** The councils whose contracts are looked at: only those whose cases someone has read one by one. */
export const SIGNAL_COUNCILS = ["502173653"];

/** How close to the limit counts as next to it, and how many such contracts one company needs to be listed. */
const NEXT_TO = 0.95;
const TIMES = 3;
/** Given and paid, at least this much of each, by the same council in the same years. */
const BOTH_AT_LEAST = 20_000;
/** What makes a company's public work nearly all one council's: this share of it, once it is this much. */
const NEARLY_ALL = 0.9;
const NEARLY_ALL_CONTRACTS = 10;
const NEARLY_ALL_AMOUNT = 200_000;
/** Won at the most the council would pay, give or take a rounding. */
const FULL_PRICE = 0.999;

/** A contract as the page shows it. */
export interface SignalContract {
  id: string;
  nif: string;
  object: string | null;
  price: number;
  signed: string | null;
  /** The law's limit for the way it was awarded, where that is what the signal is about. */
  limit?: number;
  /** Whether the only bidder won at the base price. */
  full?: true;
}

export interface NextToLimit {
  nif: string;
  contracts: SignalContract[];
}

export interface GivenAndPaid {
  nif: string;
  given: Contracts;
  paid: Contracts;
}

export interface NearlyAll {
  nif: string;
  here: Contracts;
  everywhere: Contracts;
}

/** `data/signals/<nif>.json` */
export interface Signals {
  names: Record<string, string>;
  years: number[];
  contracts: number;
  above: SignalContract[];
  next: { contracts: number; checked: number; companies: NextToLimit[] };
  alone: { tenders: number; contracts: SignalContract[] };
  both: { years: number[]; organisations: GivenAndPaid[] };
  nearlyAll: NearlyAll[];
}

export const signalsPath = (nif: string): string => `signals/${nif}.json`;

type Kept = Pick<
  Contract,
  "contractId" | "winner" | "winners" | "object" | "contractType" | "procedure" | "legalBasis" | "regime" | "bidders" | "price" | "basePrice" | "signedDate"
> & {
  winnerTaxId: string;
};

/** One year of contracts: those of the councils looked at, and what each organisation won from everyone. */
export interface ContractDigest {
  councils: Record<string, Kept[]>;
  won: [nif: string, ...Contracts][];
}

/** Undefined for a year collected before the feed said what a contract was based on. */
export function digestContracts(rows: Contract[]): ContractDigest | undefined {
  if (!rows.some((row) => row.legalBasis)) return undefined;
  const councils: ContractDigest["councils"] = Object.fromEntries(SIGNAL_COUNCILS.map((nif) => [nif, []]));
  const won = new Map<string, Contracts>();
  for (const row of rows) {
    const { winnerTaxId, winner, contractId, winners, object, contractType, procedure, legalBasis, regime, bidders, price, basePrice, signedDate } = row;
    const [count, amount] = won.get(winnerTaxId) ?? [0, 0];
    won.set(winnerTaxId, [count + 1, amount + (price ?? 0)]);
    councils[row.buyerTaxId ?? ""]?.push({
      contractId,
      winnerTaxId,
      winner: winner.trim().replaceAll("&amp;", "&"),
      winners,
      object,
      contractType,
      procedure,
      legalBasis,
      regime,
      bidders,
      price,
      basePrice,
      signedDate,
    });
  }
  return { councils, won: [...won].map(([nif, [count, amount]]) => [nif, count, cents(amount)]) };
}

interface Limits {
  direct: { works: number; other: number };
  consulted?: { works: number; other: number };
}
/** Until 2017 there was only one way of choosing whom to ask (DL 18/2008, articles 19 and 20). */
const BEFORE_2018: Limits = { direct: { works: 150_000, other: 75_000 } };
/** DL 111-B/2017, for procedures begun from 1 January 2018. */
const FROM_2018: Limits = { direct: { works: 30_000, other: 20_000 }, consulted: { works: 150_000, other: 75_000 } };
/** DL 177/2026, for procedures begun from 1 October 2026. */
const FROM_OCTOBER_2026: Limits = { direct: { works: 150_000, other: 75_000 }, consulted: { works: 1_000_000, other: 130_000 } };

function lawOf({ regime, signedDate }: Kept): Limits | undefined {
  if (regime === null || regime === undefined) return undefined;
  if (regime.includes("18/2008")) return BEFORE_2018;
  if (regime.includes("177/2026")) return FROM_OCTOBER_2026;
  if (!/111-B\/2017|30\/2021/.test(regime)) return undefined;
  // Some of these name the old law out of habit: they are held to the limits that favour them.
  return (signedDate ?? "") >= "2026-10-01" ? FROM_OCTOBER_2026 : FROM_2018;
}

/** A contract awarded by its value, and not for a reason such as urgency or there being one supplier, which has no limit. */
const BY_VALUE = /^Artigo (?:19\.º|20\.º, n\.º 1), alínea/;

/** The value the law wanted a contract to stay below, for the way it was awarded. */
export function limitOf(contract: Kept): number | undefined {
  if (!BY_VALUE.test(contract.legalBasis ?? "")) return undefined;
  const law = lawOf(contract);
  const limits = /^ajuste direto/i.test(contract.procedure ?? "") ? law?.direct : /^consulta prévia/i.test(contract.procedure ?? "") ? law?.consulted : undefined;
  return limits?.[/empreitadas/i.test(contract.contractType ?? "") ? "works" : "other"];
}

/**
 * What had limits of its own while it lasted, whatever basis was written down: clearing land against fire (the State
 * budgets of 2019 to 2022), the pandemic (DL 10-A/2020) and the storms of 2026 (DL 40-A/2026).
 */
const FIRE = /combust[ií]v|limpeza de vias públicas \(|floresta|inc[eê]ndio/i;
const PANDEMIC = /covid|prote[cç][aã]o individual|máscara|desinfe/i;
const STORM = /intemp[eé]rie|tempestade|calamidade|kristin|desobstru|estabiliza|restabelec/i;
function hadOtherLimits({ object, signedDate }: Kept): boolean {
  const signed = signedDate ?? "";
  const about = object ?? "";
  return FIRE.test(about) || (signed >= "2020-03" && signed < "2023" && PANDEMIC.test(about)) || (signed >= "2026-01-28" && STORM.test(about));
}

const byAmount = (a: { price: number }, b: { price: number }): number => b.price - a.price;

export function signalsOf(council: string, years: Map<number, ContractDigest>, subsidies: Map<number, SubsidyDigest>): Signals {
  const names: Record<string, string> = {};
  const contracts: Kept[] = [];
  const everywhere = new Map<string, Contracts>();
  const here = new Map<string, Contracts>();
  const paid = new Map<string, Contracts>();
  for (const [year, digest] of [...years].toSorted(([a], [b]) => a - b)) {
    for (const [nif, count, amount] of digest.won) add(everywhere, nif, count, amount);
    for (const contract of digest.councils[council] ?? []) {
      contracts.push(contract);
      add(here, contract.winnerTaxId, 1, contract.price ?? 0);
      if (subsidies.has(year)) add(paid, contract.winnerTaxId, 1, contract.price ?? 0);
      names[contract.winnerTaxId] = contract.winner;
    }
  }

  const above: SignalContract[] = [];
  const next = new Map<string, SignalContract[]>();
  let checked = 0;
  const alone: SignalContract[] = [];
  let tenders = 0;
  for (const contract of contracts) {
    const price = contract.price ?? 0;
    const shown: SignalContract = { id: contract.contractId, nif: contract.winnerTaxId, object: contract.object, price, signed: contract.signedDate };
    const limit = limitOf(contract);
    if (limit !== undefined && price > 0) {
      checked += 1;
      if (price > limit && !hadOtherLimits(contract)) above.push({ ...shown, limit });
      if (price < limit && price >= limit * NEXT_TO) next.set(contract.winnerTaxId, [...(next.get(contract.winnerTaxId) ?? []), { ...shown, limit }]);
    }
    if (/^concurso público/i.test(contract.procedure ?? "") && contract.bidders) {
      tenders += 1;
      if (contract.bidders === 1) alone.push(contract.basePrice && price >= contract.basePrice * FULL_PRICE ? { ...shown, full: true } : shown);
    }
  }

  const given = new Map<string, Contracts>();
  for (const digest of subsidies.values()) {
    for (const [nif, amount, count] of digest.grantors.find((grantor) => grantor.nif === council)?.given ?? []) add(given, nif, count, amount);
  }
  const both = [...given].flatMap(([nif, received]): GivenAndPaid[] => {
    const won = paid.get(nif);
    return won && Math.min(won[1], received[1]) >= BOTH_AT_LEAST ? [{ nif, given: rounded(received), paid: rounded(won) }] : [];
  });
  const nearlyAll = [...here].flatMap(([nif, won]): NearlyAll[] => {
    const all = everywhere.get(nif) ?? won;
    return won[0] >= NEARLY_ALL_CONTRACTS && won[1] >= NEARLY_ALL_AMOUNT && won[1] >= all[1] * NEARLY_ALL ? [{ nif, here: rounded(won), everywhere: rounded(all) }] : [];
  });

  const companies = [...next]
    .filter(([, listed]) => listed.length >= TIMES)
    .map(([nif, listed]): NextToLimit => ({ nif, contracts: listed.toSorted((a, b) => (b.signed ?? "").localeCompare(a.signed ?? "")) }));
  const signals: Omit<Signals, "names"> = {
    years: [...years.keys()].toSorted((a, b) => a - b),
    contracts: new Set(contracts.map((contract) => contract.contractId)).size,
    above: above.toSorted((a, b) => b.price - (b.limit ?? 0) - (a.price - (a.limit ?? 0))),
    next: {
      contracts: [...next.values()].flat().length,
      checked,
      companies: companies.toSorted((a, b) => b.contracts.length - a.contracts.length || total(b.contracts) - total(a.contracts)),
    },
    alone: { tenders, contracts: alone.toSorted(byAmount) },
    both: { years: [...subsidies.keys()].toSorted((a, b) => a - b), organisations: both.toSorted((a, b) => Math.min(b.given[1], b.paid[1]) - Math.min(a.given[1], a.paid[1])) },
    nearlyAll: nearlyAll.toSorted((a, b) => b.here[1] - a.here[1]),
  };
  const listed = new Set([...signals.above, ...signals.next.companies, ...signals.alone.contracts, ...signals.both.organisations, ...signals.nearlyAll].map(({ nif }) => nif));
  return { ...signals, names: Object.fromEntries([...listed].map((nif) => [nif, names[nif] ?? nif])) };
}

const total = (contracts: SignalContract[]): number => contracts.reduce((sum, { price }) => sum + price, 0);
const rounded = ([count, amount]: Contracts): Contracts => [count, cents(amount)];

function add(tallies: Map<string, Contracts>, nif: string, count: number, amount: number): void {
  const [counted, summed] = tallies.get(nif) ?? [0, 0];
  tallies.set(nif, [counted + count, summed + amount]);
}
