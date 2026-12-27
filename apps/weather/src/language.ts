import { type Language, languageOf } from "../worker/language.ts";

/**
 * The language the page is in, which its address says and which never changes while it is open.
 * What the page says is written in both at the place that says it.
 */

export const LANGUAGE: Language = languageOf("location" in globalThis ? globalThis.location.hostname : "");
export const LOCALE = LANGUAGE === "en" ? "en-GB" : "pt-PT";

export const say = <Words>(portuguese: Words, english: Words): Words => (LANGUAGE === "en" ? english : portuguese);
