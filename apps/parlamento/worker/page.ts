import { type Language, ORIGIN, SITE } from "../src/language.ts";

/** What stands between these in index.html is about the page itself, and is written again for each language. */
const HEAD = /<!-- about -->[\s\S]*<!-- \/about -->/u;

const about = (language: Language): string => {
  const { title, description } = SITE[language];
  const other = language === "en" ? "pt_PT" : "en_GB";
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<link rel="canonical" href="${ORIGIN[language]}/" />`,
    `<link rel="alternate" hreflang="pt" href="${ORIGIN.pt}/" />`,
    `<link rel="alternate" hreflang="en" href="${ORIGIN.en}/" />`,
    `<link rel="alternate" hreflang="x-default" href="${ORIGIN.pt}/" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:url" content="${ORIGIN[language]}/" />`,
    `<meta property="og:image" content="${ORIGIN[language]}/og.jpg" />`,
    `<meta property="og:locale" content="${language === "en" ? "en_GB" : "pt_PT"}" />`,
    `<meta property="og:locale:alternate" content="${other}" />`,
  ].join("\n    ");
};

/** index.html as it is sent at one address: in its language, and saying where it is in the other. */
export const pageIn = (html: string, language: Language): string =>
  html
    .replace('<html lang="pt">', `<html lang="${language}">`)
    .replace(HEAD, () => about(language))
    .replace(/<noscript>[\s\S]*<\/noscript>/u, () => `<noscript>${SITE[language].noscript}</noscript>`);
