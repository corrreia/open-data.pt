import type { Reservoir } from "./api.ts";

/** The words a name keeps small. */
const SMALL = new Set(["da", "das", "de", "do", "dos"]);

/** A reservoir's name as it is written: APA has them all in capitals. */
export function damOf(reservoir: Pick<Reservoir, "name">): string {
  return reservoir.name
    .toLocaleLowerCase("pt")
    .replace("st.a ", "santa ")
    .replace(/^s\. /, "são ")
    .split(" ")
    .map((word) => (SMALL.has(word) ? word : word.replace(/(^|-)\p{L}/gu, (letter) => letter.toLocaleUpperCase("pt"))))
    .join(" ");
}
