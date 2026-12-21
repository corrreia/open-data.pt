import { pagePath, sitePageAt } from "@open-data-pt/api";

/**
 * The page's language. English pages are where they always were; each one in European Portuguese
 * is the same page under /pt/ (/pt/catalog/?topic=energy), which the kernel serves from the same
 * build with `lang="pt-PT"`. Links within a language open in place; one to the other language loads
 * the site anew (`sitePageOf`), so the language is read once, from the address, and never changes
 * while the tab's page is loaded.
 */
export type Locale = "en" | "pt";

const PORTUGUESE_PATH = /^\/pt(?=\/|$)/;

const localeOf = (pathname: string): Locale => (PORTUGUESE_PATH.test(pathname) ? "pt" : "en");

const path = "location" in globalThis ? globalThis.location.pathname : "/";

export const LOCALE: Locale = localeOf(path);

/**
 * The locale numbers and dates are written in. A Portuguese page writes them as Portugal does; an
 * English one as the reader's English does, or as British English for a reader whose browser is set
 * to another language, since the page's words are English either way.
 */
export const INTL_LOCALE = LOCALE === "pt" ? "pt-PT" : englishLocale();

function englishLocale() {
  const languages = "navigator" in globalThis ? globalThis.navigator.languages : [];
  return languages.find((language) => /^en(-|$)/i.test(language)) ?? "en-GB";
}

/** What `lang` says each language is, for the links that offer the other one. */
export const LANGUAGE_TAG = { en: "en", pt: "pt-PT" } satisfies { [locale in Locale]: string };

/**
 * The words for this page's language. Each part of the site keeps its English and its Portuguese
 * side by side, and the Portuguese has to say everything the English does: a missing key, or a
 * phrase that takes a count in one language and not in the other, fails the type check.
 */
export function inLocale<T>(text: { en: T; pt: NoInfer<T> }): T {
  return text[LOCALE];
}

/** A page's path without its language: "/pt/catalog/" is "/catalog/". */
export const englishPath = (pathname: string) => pathname.replace(PORTUGUESE_PATH, "") || "/";

/**
 * The page a path opens in this page's language, by its English path, with or without the closing
 * slash; undefined for a page in the other language and for a path that is no page (/docs, /api, /llms.txt).
 */
export function pageInLocale(pathname: string): string | undefined {
  if (localeOf(pathname) !== LOCALE) return undefined;
  return pageAt(englishPath(pathname));
}

function pageAt(pathname: string): string | undefined {
  const path = pagePath(pathname);
  return (sitePageAt(path) ?? sitePageAt(`${path}/`))?.path;
}

/**
 * A link to one of the site's pages, in the language of this one: on a Portuguese page, "/catalog/"
 * is "/pt/catalog/". Anything else, and every address on another site, is left as it is.
 */
export function localHref(href: string): string {
  if (LOCALE === "en" || !href.startsWith("/") || href.startsWith("//")) return href;
  const url = new URL(href, "https://open-data.pt");
  return pageAt(url.pathname) ? `/pt${href}` : href;
}

/** This page in the other language: the same address, query and fragment, with /pt/ added or taken off. */
export function otherLanguageHref(location: Pick<Location, "pathname" | "search" | "hash">): string {
  const { pathname, search, hash } = location;
  const english = englishPath(pathname);
  const target = LOCALE === "pt" ? english : `/pt${english}`;
  return `${target}${search}${hash}`;
}
