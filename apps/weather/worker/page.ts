import { type Language, ORIGINS, SITE, titleOf } from "./language.ts";

/** What stands between these in index.html is about the page itself, and is written again for each language and address. */
const HEAD = /<!-- about -->[\s\S]*<!-- \/about -->/u;

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

function about(language: Language, asked: string, place: string | undefined): string {
  const path = escaped(asked);
  const { title, description } = SITE[language];
  const named = escaped(place === undefined ? title : titleOf(language, place));
  const other = language === "en" ? "pt" : "en";
  return [
    `<title>${named}</title>`,
    `<meta name="description" content="${escaped(description)}" />`,
    `<link rel="canonical" href="${ORIGINS[language]}${path}" />`,
    `<link rel="alternate" hreflang="pt" href="${ORIGINS.pt}${path}" />`,
    `<link rel="alternate" hreflang="en" href="${ORIGINS.en}${path}" />`,
    `<link rel="alternate" hreflang="x-default" href="${ORIGINS.pt}${path}" />`,
    `<meta property="og:title" content="${named}" />`,
    `<meta property="og:description" content="${escaped(description)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:url" content="${ORIGINS[language]}${path}" />`,
    `<meta property="og:image" content="${ORIGINS[language]}/og.jpg" />`,
    `<meta property="og:locale" content="${language === "en" ? "en_GB" : "pt_PT"}" />`,
    `<meta property="og:locale:alternate" content="${other === "en" ? "en_GB" : "pt_PT"}" />`,
  ].join("\n    ");
}

/** index.html as it is sent for one address: in its language, and saying where it is in the other. */
export function pageIn(html: string, language: Language, path: string, place: string | undefined): string {
  return html
    .replace('<html lang="pt">', `<html lang="${language}">`)
    .replace(HEAD, () => about(language, path, place))
    .replace(/<noscript>[\s\S]*<\/noscript>/u, () => `<noscript>${SITE[language].noscript}</noscript>`);
}
