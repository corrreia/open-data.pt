import type { FeedPolicy } from "#/catalog/define";
import { MIB } from "#/formats/udata/feeds";

export const IMPIC_ATTRIBUTION = "IMPIC · Instituto dos Mercados Públicos, do Imobiliário e da Construção";

/** What every year of contracts is, whatever the year. */
export function contractsDescription(year: number): string {
  return `Contracts of ${year} that public bodies registered in Portal BASE, one record for each organisation that won one: who bought, who won, what for, by what procedure and legal basis, how many bid where that is known, and for how much. The price is the one agreed at signing, not what was paid in the end, and a contract won together carries its whole price on each winner, so count each contractId once in a total. Winners that are people are left out here, and so are those IMPIC gives no Portuguese tax number, most of them people or companies from abroad.`;
}

/** Each year's file is replaced whole, so the product is the year as it stands, without a history of its rows. */
export function contractsPolicy(cadenceSeconds: number): FeedPolicy {
  return { cadenceSeconds, timeoutSeconds: 1_200, maxBytes: 120 * MIB, maxOutputBytes: 192 * MIB, historyMode: "latest" };
}
