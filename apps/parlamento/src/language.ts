export type Language = "pt" | "en";
export type Words = Readonly<Record<Language, string>>;

const ENGLISH_HOST = "parliament.";

/** The address says the language; the switch on the page can change it. */
export const languageOf = (hostname: string): Language => (hostname.startsWith(ENGLISH_HOST) ? "en" : "pt");

export const LOCALE = { pt: "pt-PT", en: "en-GB" } satisfies Words;

export const dateIn = (date: string, language: Language): string =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString(LOCALE[language], { day: "numeric", month: "long", year: "numeric" });

const PHASES = new Map<string, Words>([
  ["Votação na generalidade", { pt: "Primeira votação, na generalidade", en: "First vote, on the general principle" }],
  ["Votação final global", { pt: "Votação final global", en: "Final vote" }],
  ["Votação na especialidade", { pt: "Votação na especialidade, artigo a artigo", en: "Vote on a detail" }],
  ["Votação Deliberação", { pt: "Deliberação", en: "Resolution" }],
  ["Votação final", { pt: "Votação final", en: "Final vote" }],
  ["Votação global", { pt: "Votação global", en: "Overall vote" }],
]);
export const phaseIn = (phase: string, language: Language): string => PHASES.get(phase)?.[language] ?? phase;

const RESULTS = new Map<string, Words>([
  ["Aprovado", { pt: "Aprovado", en: "Passed" }],
  ["Rejeitado", { pt: "Rejeitado", en: "Rejected" }],
  ["Prejudicado", { pt: "Prejudicado", en: "Superseded" }],
]);
export const resultIn = (result: string, language: Language): string => RESULTS.get(result)?.[language] ?? result;
