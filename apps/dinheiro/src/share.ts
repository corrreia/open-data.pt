/** The arithmetic of a 100-euro note cut by who the money went to, or came from. */

/** Who gave or received a part of the money. */
export interface Part {
  key: string;
  name: string;
  amount: number;
  href?: string | undefined;
}

/** Parts with a name of their own; everyone smaller shares the last piece. */
const NAMED = 5;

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
  return [...sorted.slice(0, NAMED), { key: "others", name: others(rest.length), amount: rest.reduce((sum, part) => sum + part.amount, 0), href: othersHref }];
}

const ROW = 78;
const GAP = 7;

export interface Piece {
  /** Where the piece was in the whole note, and where it lies once cut. */
  from: number;
  top: number;
  height: number;
  rowTop: number;
  rowHeight: number;
}

interface Layout {
  pieces: Piece[];
  height: number;
}

/** Lays the pieces beside the rows that name them. Each piece is as tall as its share; a row is never too short to read. */
export function layout(amounts: number[], noteHeight: number): Layout {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  const heights = amounts.map((amount) => (total > 0 ? (amount / total) * noteHeight : 0));
  const rows = heights.map((height) => Math.max(ROW, height + GAP));
  const rowsHeight = rows.reduce((sum, row) => sum + row, 0);
  const spread = noteHeight + GAP * (amounts.length - 1);
  const height = Math.max(rowsHeight, spread);
  let from = 0;
  let top = (height - spread) / 2;
  let rowTop = (height - rowsHeight) / 2;
  const pieces = heights.map((pieceHeight, index): Piece => {
    const rowHeight = rows[index] ?? ROW;
    const piece = { from, top, height: pieceHeight, rowTop, rowHeight };
    from += pieceHeight;
    top += pieceHeight + GAP;
    rowTop += rowHeight;
    return piece;
  });
  return { pieces, height };
}
