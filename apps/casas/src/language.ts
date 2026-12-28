/** The site speaks one language at each address: casas.open-data.pt Portuguese, homes.open-data.pt English. */
export type Language = "pt" | "en";

/** The host that serves the same site in the other language, here or on a computer that is building it. */
export function otherHost(host: string): string {
  if (host.startsWith("homes.")) return host.replace("homes.", "casas.");
  return `homes.${host.replace(/^casas\./, "")}`;
}
