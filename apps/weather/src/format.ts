/** How the site writes dates, times and numbers: in the page's language, on the clock of the place they are about. */

import { LOCALE, say } from "./language.ts";
import { regionOf } from "./regions.ts";

const DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: "Europe/Lisbon", weekday: "long", day: "numeric", month: "long" });
const WEEKDAY = new Intl.DateTimeFormat(LOCALE, { timeZone: "Europe/Lisbon", weekday: "long" });
const SHORT_DATE = new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC", day: "numeric", month: "short" });

/** A clock for each of the country's two hours: the Azores are one behind. */
const clocks = (options: Intl.DateTimeFormatOptions) => {
  const make = (timeZone: string): Intl.DateTimeFormat => new Intl.DateTimeFormat(LOCALE, { ...options, timeZone });
  const [lisbon, azores] = [make("Europe/Lisbon"), make("Atlantic/Azores")];
  return (longitude: number | undefined): Intl.DateTimeFormat => (longitude !== undefined && regionOf(longitude) === "Açores" ? azores : lisbon);
};
const HOUR = clocks({ hour: "2-digit", minute: "2-digit" });
const WHEN = clocks({ weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const MOMENT = clocks({ weekday: "long", hour: "2-digit", minute: "2-digit" });
const NUMBER = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });

/** A calendar date as IPMA writes it, `2026-11-11`, as an instant in the middle of that day. */
const noon = (date: string): Date => new Date(`${date}T12:00:00Z`);
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export const format = {
  /** "Hoje", "Amanhã", or the day by name. */
  day(date: string, today: string): string {
    const days = Math.round((noon(date).getTime() - noon(today).getTime()) / 86_400_000);
    return days === 0 ? say("Hoje", "Today") : days === 1 ? say("Amanhã", "Tomorrow") : capital(DAY.format(noon(date)));
  },
  /** The same in a word: "Hoje", "Amanhã", "Segunda". */
  dayWord(date: string, today: string): string {
    const days = Math.round((noon(date).getTime() - noon(today).getTime()) / 86_400_000);
    return days === 0 ? say("Hoje", "Today") : days === 1 ? say("Amanhã", "Tomorrow") : capital(WEEKDAY.format(noon(date)).replace("-feira", ""));
  },
  /** How far something is, to the kilometre: "a 12 km". */
  away: (km: number): string => (km < 1 ? say("a menos de 1 km", "less than 1 km away") : say(`a ${Math.round(km)} km`, `${Math.round(km)} km away`)),
  shortDate: (time: string): string => SHORT_DATE.format(new Date(time)),
  /** The hour, on the clock of the place at a longitude, or on Lisbon's. */
  hour: (time: string, longitude?: number): string => HOUR(longitude).format(new Date(time)),
  when: (time: string, longitude?: number): string => WHEN(longitude).format(new Date(time)),
  /** A day of the week and the hour, to the half: "Domingo, 14:30". */
  moment: (at: Date, longitude?: number): string => capital(MOMENT(longitude).format(new Date(Math.round(at.getTime() / 1_800_000) * 1_800_000))).replace("-feira", ""),
  number: (value: number): string => NUMBER.format(value),
  /** A value with its unit, held together on one line, or a dash when there is none. */
  measure: (value: number | null | undefined, unit: string): string => (value === null || value === undefined ? "–" : `${NUMBER.format(value)} ${unit}`),
  /** A range with its unit, as "2,4 a 3,3 m", with an en dash for none. */
  range: (low: number | null, high: number | null, unit: string): string =>
    low === null || high === null ? "–" : low === high ? `${NUMBER.format(low)} ${unit}` : `${NUMBER.format(low)} ${say("a", "to")} ${NUMBER.format(high)} ${unit}`,
  degrees: (value: number | null): string => (value === null ? "–" : `${Math.round(value)}°`),
};

/** Today's date in Lisbon, as IPMA writes dates. */
export function lisbonToday(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Lisbon" }).format(new Date());
}

/** The eight compass points IPMA names a direction by, in degrees clockwise from north, with their names. */
export const COMPASS = new Map([
  ["N", { degrees: 0, name: say("norte", "the north") }],
  ["NE", { degrees: 45, name: say("nordeste", "the north-east") }],
  ["E", { degrees: 90, name: say("leste", "the east") }],
  ["SE", { degrees: 135, name: say("sueste", "the south-east") }],
  ["S", { degrees: 180, name: say("sul", "the south") }],
  ["SW", { degrees: 225, name: say("sudoeste", "the south-west") }],
  ["W", { degrees: 270, name: say("oeste", "the west") }],
  ["NW", { degrees: 315, name: say("noroeste", "the north-west") }],
]);
