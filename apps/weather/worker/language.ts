/**
 * The site's two languages, each at an address of its own, and what a page says of itself before
 * its script runs. A page has the same path in both, so that one can point to the other.
 */

export type Language = "pt" | "en";

export const ORIGINS = { pt: "https://tempo.open-data.pt", en: "https://weather.open-data.pt" } as const satisfies Record<Language, string>;

/** Portuguese, but at the English address. */
export const languageOf = (hostname: string): Language => (hostname.startsWith("weather.") ? "en" : "pt");

export const SITE = {
  pt: {
    title: "Tempo em Portugal",
    description: "O tempo em cada concelho de Portugal com os dados do IPMA: previsão, avisos, observações, mar, índice UV, perigo de incêndio, sismos e trovoada.",
    short: "Tempo",
    noscript: 'Este site precisa de JavaScript para ler os dados do IPMA em open-data.pt. Os mesmos dados estão em <a href="https://www.ipma.pt/">ipma.pt</a>.',
  },
  en: {
    title: "Weather in Portugal",
    description: "The weather in every municipality of Portugal, from IPMA's data: forecast, warnings, observations, sea, UV index, fire danger, earthquakes and lightning.",
    short: "Weather",
    noscript: 'This site needs JavaScript to read IPMA\'s data from open-data.pt. The same data is at <a href="https://www.ipma.pt/en/">ipma.pt</a>.',
  },
} as const satisfies Record<Language, Record<"title" | "description" | "short" | "noscript", string>>;

/** What a municipality is called: Lisbon is the only one English has a name of its own for. */
export const nameIn = (language: Language, place: { slug: string; name: string }): string => (language === "en" && place.slug === "lisboa" ? "Lisbon" : place.name);

/** A page about one municipality, by its name. */
export const titleOf = (language: Language, place: string): string => (language === "en" ? `Weather in ${place}` : `Tempo em ${place}`);
