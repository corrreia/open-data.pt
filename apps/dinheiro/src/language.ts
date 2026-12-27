/** The site speaks one language at each address: dinheiro.open-data.pt Portuguese, money.open-data.pt English. */
export type Language = "pt" | "en";

/** `worker.ts` answers each address with the page in its language; the tests have no page and read Portuguese. */
export const LANGUAGE: Language = globalThis.document?.documentElement.lang === "en" ? "en" : "pt";

/** The host that serves the same site in the other language, here or on a computer that is building it. */
export function otherHost(host: string): string {
  if (host.startsWith("money.")) return host.replace("money.", "dinheiro.");
  return `money.${host.replace(/^dinheiro\./, "")}`;
}
