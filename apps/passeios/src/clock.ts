import type { Town } from "./places.ts";

/** Minutes as a clock shows them. */
export function clock(minutes: number): string {
  const m = Math.round(minutes) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Minutes as people say them, to the nearest five. */
export function length(minutes: number): string {
  const m = Math.max(5, Math.round(minutes / 5) * 5),
    hours = Math.floor(m / 60),
    rest = m % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours}h` : `${hours}h${String(rest).padStart(2, "0")}`;
}

/** Minutes since midnight in a town, wherever the page is read. */
export function minutesIn(town: Town, date: Date): number {
  const timeZone = ["c", "madeira", "portosanto"].includes(town.i) ? "Europe/Lisbon" : "Atlantic/Azores",
    [hours, minutes] = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(date).split(":");
  return Number(hours) * 60 + Number(minutes);
}
