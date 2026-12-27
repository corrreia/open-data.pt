import type { FeedPolicy } from "#/catalog/define";
import { MIB } from "#/formats/udata/feeds";

export const IGF_ATTRIBUTION = "Inspeção-Geral de Finanças – Autoridade de Auditoria (IGF)";

/** What every year's list is, whatever the year. */
export function subsidiesDescription(year: number): string {
  return `Subsidies and other public benefits that Portuguese public bodies reported to IGF for ${year} under Lei n.º 64/2013: who gave, who received, how much, when it was decided and what for. Recipients that are people are left out here, and so are foreign recipients, which the list does not tell apart from people. IGF publishes what each body reported and does not answer for omissions or errors; subsidies between public bodies are not in it. What Fundo de Contragarantia Mútuo reports is guarantees given on loans, not money paid, and repeats lines by the thousand: leave its rows out of any total.`;
}

/**
 * Once a month: IGF publishes a year's list in the spring after it and seldom touches it again. A list that is
 * replaced is replaced whole, so the product is the list as it stands, without a history of its rows.
 */
export const SUBSIDIES_POLICY: FeedPolicy = { cadenceSeconds: 2_592_000, timeoutSeconds: 900, maxBytes: 48 * MIB, maxOutputBytes: 192 * MIB, historyMode: "latest" };
