import { say } from "./language.ts";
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
  ["LSB", say("Lisboa", "Lisbon")],
  ["PTG", "Portalegre"],
  ["PTO", "Porto"],
  ["STM", "Santarém"],
  ["STB", "Setúbal"],
  ["VCT", "Viana do Castelo"],
  ["VRL", "Vila Real"],
  ["VIS", "Viseu"],
  ["MCN", say("Madeira, costa norte", "Madeira, north coast")],
  ["MCS", say("Madeira, costa sul", "Madeira, south coast")],
  ["MRM", say("Madeira, regiões montanhosas", "Madeira, mountains")],
  ["MPS", "Porto Santo"],
  ["AOC", say("Açores, grupo ocidental", "Azores, western group")],
  ["ACE", say("Açores, grupo central", "Azores, central group")],
  ["AOR", say("Açores, grupo oriental", "Azores, eastern group")],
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

const KINDS = new Map([
  ["Agitação Marítima", "Rough sea"],
  ["Nevoeiro", "Fog"],
  ["Tempo Frio", "Cold weather"],
  ["Tempo Quente", "Hot weather"],
  ["Precipitação", "Rain"],
  ["Neve", "Snow"],
  ["Trovoada", "Thunderstorms"],
  ["Vento", "Wind"],
]);
/** What a warning is of. */
export const kindOf = (warning: Warning): string => say(warning.type, KINDS.get(warning.type) ?? warning.type);

export const inForce = (warning: Warning, now: number): boolean => Date.parse(warning.startTime) <= now;
export const countOf = (many: number): string => `${many} ${many === 1 ? say("aviso", "warning") : say("avisos", "warnings")}`;

/** A longitude inside an area, to tell its hours by: only the Azores keep another clock. */
export const longitudeOf = (areaCode: string): number | undefined => PLACES.find((place) => place.area === areaCode)?.longitude;
