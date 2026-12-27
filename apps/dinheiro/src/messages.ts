import { LANGUAGE } from "./language.ts";
import { en } from "./messages/en.tsx";
import { pt } from "./messages/pt.tsx";

/** Everything the pages say, in the page's language. What the public lists say stays in Portuguese. */
export const t = LANGUAGE === "en" ? en : pt;
