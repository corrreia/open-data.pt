/** The arithmetic of a 100-euro note shared out by who the money went to, or came from. */

/** Who gave or received a part of the money. */
export interface Part {
  key: string;
  name: string;
  amount: number;
  href?: string | undefined;
  /** Not the name of anyone: said in the page's language. */
  own?: boolean;
  /** Not money handed over. */
  waived?: boolean;
}

/** Parts with a name of their own; everyone smaller shares the last piece. */
export const NAMED = 5;

/** How many of 100 euros each amount is, in whole euros that add up to 100. */
export function outOfHundred(amounts: number[]): number[] {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  const exact = amounts.map((amount) => (total > 0 ? (amount / total) * 100 : 0));
  const whole = exact.map(Math.floor);
  const left = Math.round(exact.reduce((sum, share) => sum + share, 0)) - whole.reduce((sum, share) => sum + share, 0);
  const byRemainder = exact.map((share, index) => ({ index, remainder: share - Math.floor(share) })).toSorted((a, b) => b.remainder - a.remainder);
  for (const { index } of byRemainder.slice(0, left)) whole[index] = (whole[index] ?? 0) + 1;
  return whole;
}

/** The largest parts, and one for all the others when there are at least two of them. */
export function cut(parts: Part[], others: (count: number) => string, othersHref?: string): Part[] {
  const sorted = parts.filter((part) => part.amount > 0).toSorted((a, b) => b.amount - a.amount);
  if (sorted.length <= NAMED + 1) return sorted;
  const rest = sorted.slice(NAMED);
  return [...sorted.slice(0, NAMED), { key: "others", name: others(rest.length), amount: rest.reduce((sum, part) => sum + part.amount, 0), href: othersHref, own: true }];
}

/** The room a name of three lines needs beside the note, and the space between a long part and the next. */
const ROW = 92;
const GAP = 7;

/** One part of the note, measured along it: down it when it stands, across it when it lies. */
export interface Piece {
  start: number;
  length: number;
  /** The place of its name: a row beside a standing note, a column under a lying one. */
  slotStart: number;
  slotLength: number;
}

interface Layout {
  pieces: Piece[];
  length: number;
}

/**
 * Lays out the parts of the note and their names. Each part is as long as its share. Without `room`, each name has a row as long
 * as its piece and never too short to read; with it, the names share the room equally.
 */
export function layout(amounts: number[], noteLength: number, room?: number, row = ROW): Layout {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  const lengths = amounts.map((amount) => (total > 0 ? (amount / total) * noteLength : 0));
  const slots = lengths.map((length) => (room === undefined ? Math.max(row, length + GAP) : room / amounts.length));
  const slotsLength = slots.reduce((sum, slot) => sum + slot, 0);
  const length = Math.max(slotsLength, noteLength);
  let start = (length - noteLength) / 2;
  let slotStart = (length - slotsLength) / 2;
  const pieces = lengths.map((pieceLength, index): Piece => {
    const slotLength = slots[index] ?? row;
    const piece = { start, length: pieceLength, slotStart, slotLength };
    start += pieceLength;
    slotStart += slotLength;
    return piece;
  });
  return { pieces, length };
}
