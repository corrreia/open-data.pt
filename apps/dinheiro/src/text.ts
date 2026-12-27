import type { Kind } from "./format.ts";

const whole = new Intl.NumberFormat("pt-PT", { useGrouping: "always", maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR", useGrouping: "always" });
const oneDecimal = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 1 });
const twoDecimals = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 2 });

export const count = (value: number): string => whole.format(value);
export const euros = (value: number): string => exact.format(value);

/** An amount short enough to compare at a glance: 402 mil €, 22,7 milhões €. */
export function shortEuros(value: number): string {
  if (value >= 1e9) return `${twoDecimals.format(value / 1e9)} mil milhões €`;
  if (value >= 1e6) return `${oneDecimal.format(value / 1e6)} ${value < 1.95e6 ? "milhão" : "milhões"} €`;
  if (value >= 1e4) return `${whole.format(value / 1e3)} mil €`;
  return `${whole.format(value)} €`;
}

export function date(iso: string | null): string {
  if (iso === null) return "sem data";
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

export const plural = (value: number, one: string, many: string): string => `${count(value)} ${value === 1 ? one : many}`;

export const KINDS = { association: "Associações e fundações", company: "Empresas", other: "Outras entidades" } satisfies Record<Kind, string>;
export const KIND = { association: "Associação ou fundação", company: "Empresa", other: "Entidade" } satisfies Record<Kind, string>;

/** The years something covers: "em 2024", "de 2021 a 2025". */
export function span(years: (number | string)[]): string {
  const sorted = [...new Set(years.map(Number))].toSorted((a, b) => a - b);
  return sorted.length < 2 ? `em ${sorted[0] ?? ""}` : `de ${sorted[0]} a ${sorted.at(-1)}`;
}

/** A council's name as it is said after "a câmara": "MUNICÍPIO DO PORTO" is "do" and "Porto". */
export function council(name: string): { of: string; place: string } {
  const [, of, place] = /^(?:munic[ií]pio|c[âa]mara municipal) (d[aeo]s?) (.+)$/i.exec(name.trim()) ?? [];
  return of && place ? { of: of.toLowerCase(), place: readable(place) } : { of: "de", place: readable(name) };
}

/** Words Portuguese leaves in lower case inside a name, and initials it leaves in capitals. */
const SMALL = new Set(["a", "à", "ao", "aos", "as", "às", "com", "da", "das", "de", "do", "dos", "e", "em", "na", "nas", "no", "nos", "o", "os", "para", "por"]);
const CAPITALS = new Set([
  "SA",
  "S.A.",
  "SA.",
  "I.P.",
  "IP",
  "E.M.",
  "EM",
  "SGPS",
  "CRL",
  "C.R.L.",
  "IPSS",
  "EDP",
  "REN",
  "TML",
  "CP",
  "RTP",
  "EPE",
  "E.P.E.",
  "UDO",
  "CIM",
  "SMAS",
  "II",
  "III",
  "IV",
]);

/** The lists shout most names in capitals; those are set in ordinary case for reading, and the rest are left as written. */
export function readable(name: string): string {
  if (name !== name.toUpperCase()) return name;
  return name
    .split(" ")
    .map((word, index) => {
      const bare = word.replace(/[(),"“”]/g, "");
      if (CAPITALS.has(bare)) return word;
      const lower = word.toLocaleLowerCase("pt");
      if (index > 0 && SMALL.has(lower)) return lower;
      return lower.replace(/(^|[-("“.])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toLocaleUpperCase("pt"));
    })
    .join(" ");
}
