import type { Stop } from "./places.ts";

/** What the table of drives says when a place is over two hours away, or on another island. */
export const FAR = 255;

const RADIANS = Math.PI / 180;

/** Kilometres in a straight line. */
export function distance(a: Pick<Stop, "o" | "a">, b: Pick<Stop, "o" | "a">): number {
  const h = Math.sin(((b.a - a.a) * RADIANS) / 2) ** 2 + Math.cos(a.a * RADIANS) * Math.cos(b.a * RADIANS) * Math.sin(((b.o - a.o) * RADIANS) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Where the pair of rows is in the table, which holds each pair once: 1-0, 2-0, 2-1, 3-0… */
export const cellOf = (a: number, b: number): number => (Math.max(a, b) * (Math.max(a, b) - 1)) / 2 + Math.min(a, b);

export type Drive = (from: Stop, to: Stop) => number;

/**
 * Minutes by car without traffic, from the table `bake/` works out on the road network. Rounded up to the next five; four
 * hours, which no day allows, where the table does not reach.
 */
export const driveOn =
  (table: Uint8Array): Drive =>
  (from, to) => {
    if (from.h === to.h) return distance(from, to) < 0.25 ? 0 : 5;
    const minutes = table[cellOf(from.h, to.h)];
    return minutes === undefined || minutes === FAR ? 240 : Math.max(5, Math.ceil(minutes / 5) * 5);
  };
