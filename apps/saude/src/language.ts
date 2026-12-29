/** The site speaks one language at each address: saude.open-data.pt Portuguese, health.open-data.pt English. */
export type Language = "pt" | "en";

/** The host that serves the same site in the other language, here or on a computer that is building it. */
export function otherHost(host: string): string {
  if (host.startsWith("health.")) return host.replace("health.", "saude.");
  return `health.${host.replace(/^saude\./, "")}`;
}
