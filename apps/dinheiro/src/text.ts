import { LANGUAGE, type Language } from "./language.ts";

/** How each language writes numbers, amounts and dates. */
export function speech(language: Language) {
  const english = language === "en";
  const locale = english ? "en-GB" : "pt-PT";
  const whole = new Intl.NumberFormat(locale, { useGrouping: "always", maximumFractionDigits: 0 });
  const exact = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", useGrouping: "always" });
  const oneDecimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const twoDecimals = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const count = (value: number): string => whole.format(value);

  /** An amount short enough to compare at a glance: 402 mil €, 22,7 milhões €; €402,000, €22.7 million. */
  function shortEuros(value: number): string {
    if (english) {
      if (value >= 1e9) return `€${twoDecimals.format(value / 1e9)} billion`;
      if (value >= 1e6) return `€${oneDecimal.format(value / 1e6)} million`;
      return `€${count(value >= 1e4 ? Math.round(value / 1e3) * 1e3 : value)}`;
    }
    if (value >= 1e9) return `${twoDecimals.format(value / 1e9)} mil milhões €`;
    if (value >= 1e6) return `${oneDecimal.format(value / 1e6)} ${value < 1.95e6 ? "milhão" : "milhões"} €`;
    if (value >= 1e4) return `${count(value / 1e3)} mil €`;
    return `${count(value)} €`;
  }

  /** The same amount inside a sentence: 22,7 milhões de euros. */
  const saidEuros = (value: number): string =>
    english
      ? shortEuros(value)
      : shortEuros(value)
          .replace(/(milh(?:ão|ões)) €$/, "$1 de euros")
          .replace(/ €$/, " euros");

  /** 05/01/2021 in Portuguese; in English, where that could be May, 5 Jan 2021. */
  function date(iso: string): string {
    const [year, month, dayOfMonth] = iso.split("-");
    return english ? day.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)) : `${dayOfMonth}/${month}/${year}`;
  }

  /** The years something covers: "em 2024", "de 2021 a 2025". */
  function span(years: (number | string)[]): string {
    const sorted = [...new Set(years.map(Number))].toSorted((a, b) => a - b);
    const [first = "", last] = [sorted[0], sorted.at(-1)];
    if (sorted.length < 2) return english ? `in ${first}` : `em ${first}`;
    return english ? `from ${first} to ${last}` : `de ${first} a ${last}`;
  }

  return {
    count,
    /** To the euro: 59 500 €, €59,500. */
    roundEuros: (value: number): string => (english ? `€${count(value)}` : `${count(value)} €`),
    euros: (value: number): string => exact.format(value),
    shortEuros,
    saidEuros,
    /** Rounded down, so that only the whole of something is 100%. */
    percent: (part: number, whole: number): string => `${Math.floor((part / whole) * 100)}%`,
    date,
    span,
    plural: (value: number, one: string, many: string): string => `${count(value)} ${value === 1 ? one : many}`,
  };
}

export const { count, euros, shortEuros } = speech(LANGUAGE);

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
