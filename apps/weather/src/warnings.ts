import type { Warning } from "./api.ts";
import { PLACES } from "./places.ts";
import { WARNING_LEVELS } from "./scales.ts";

/** IPMA's warning areas by their codes: the eighteen districts, and the parts of Madeira and the Azores it warns separately. */
export const AREAS = new Map([
  ["AVR", "Aveiro"],
  ["BJA", "Beja"],
  ["BRG", "Braga"],
  ["BGC", "Bragança"],
  ["CBO", "Castelo Branco"],
  ["CBR", "Coimbra"],
  ["EVR", "Évora"],
  ["FAR", "Faro"],
  ["GDA", "Guarda"],
  ["LRA", "Leiria"],
  ["LSB", "Lisboa"],
  ["PTG", "Portalegre"],
  ["PTO", "Porto"],
  ["STM", "Santarém"],
  ["STB", "Setúbal"],
  ["VCT", "Viana do Castelo"],
  ["VRL", "Vila Real"],
  ["VIS", "Viseu"],
  ["MCN", "Madeira, costa norte"],
  ["MCS", "Madeira, costa sul"],
  ["MRM", "Madeira, regiões montanhosas"],
  ["MPS", "Porto Santo"],
  ["AOC", "Açores, grupo ocidental"],
  ["ACE", "Açores, grupo central"],
  ["AOR", "Açores, grupo oriental"],
]);

const ORDER = [...WARNING_LEVELS.keys()];
const rank = (warning: Warning): number => ORDER.indexOf(warning.level);

/** Green is IPMA saying there is nothing to warn of; a warning that has ended is history. The gravest come first, then the soonest. */
export const standing = (warnings: readonly Warning[], now: number): Warning[] =>
  warnings
    .filter((warning) => WARNING_LEVELS.has(warning.level) && Date.parse(warning.endTime) > now)
    .toSorted((a, b) => rank(b) - rank(a) || a.startTime.localeCompare(b.startTime));

/** Warnings by the area they are for, keeping their order: the area with the gravest warning first. */
export function byArea(warnings: readonly Warning[]): Map<string, Warning[]> {
  const areas = new Map<string, Warning[]>();
  for (const warning of warnings) areas.set(warning.areaCode, [...(areas.get(warning.areaCode) ?? []), warning]);
  return areas;
}

export const inForce = (warning: Warning, now: number): boolean => Date.parse(warning.startTime) <= now;
export const countOf = (many: number): string => `${many} ${many === 1 ? "aviso" : "avisos"}`;

/** A longitude inside an area, to tell its hours by: only the Azores keep another clock. */
export const longitudeOf = (areaCode: string): number | undefined => PLACES.find((place) => place.area === areaCode)?.longitude;
