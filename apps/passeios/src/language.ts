/** The site speaks one language at each address: passeios.open-data.pt Portuguese, trips.open-data.pt English. */
export type Language = "pt" | "en";

/** `worker.ts` answers each address with the page in its language; the tests have no page and read Portuguese. */
export const LANGUAGE: Language = globalThis.document?.documentElement.lang === "en" ? "en" : "pt";

/** The host that serves the same site in the other language, here or on a computer that is building it. */
export function otherHost(host: string): string {
  if (host.startsWith("trips.")) return host.replace("trips.", "passeios.");
  return `trips.${host.replace(/^passeios\./, "")}`;
}
