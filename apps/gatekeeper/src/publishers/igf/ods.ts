/** A cell of an OpenDocument sheet: what the file stores for it, not how it is displayed. */
export type OdsRow = string[];

/** A row longer than this is not a row of a list: the document is broken, or is not a spreadsheet. */
const MAX_ROW_CHARACTERS = 4 * 1024 * 1024;
/** Sheets fill their rows to the last column (16,384) with one repeated empty cell, which says nothing. */
const MAX_REPEATED_CELLS = 64;
const ROW_OPEN = /<table:table-row[\s>]/;
const ROW_CLOSE = "</table:table-row>";
const CELL = /<table:(?:covered-)?table-cell(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/table:(?:covered-)?table-cell>)/g;
const ANNOTATION = /<office:annotation[\s>][\s\S]*?<\/office:annotation>/g;

/**
 * The rows of an OpenDocument spreadsheet's `content.xml`, one at a time, holding only the row being
 * read: the file is a few megabytes in the archive and several hundred once inflated.
 *
 * A number or a date is given as the file stores it (`office:value`, `office:date-value`), never as it is
 * formatted for reading; anything else is its text. Rows with nothing in them are left out.
 */
export async function* odsRows(chunks: AsyncIterable<Uint8Array>): AsyncGenerator<OdsRow> {
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });
  let pending = "";
  /** How much of `pending` is known to hold no end of a row, so it is not searched again. */
  let searched = 0;
  for await (const chunk of chunks) {
    pending += decoder.decode(chunk, { stream: true });
    let start = 0;
    let close = pending.indexOf(ROW_CLOSE, searched);
    while (close !== -1) {
      const row = readRow(pending.slice(start, close));
      if (row.length > 0) yield row;
      start = close + ROW_CLOSE.length;
      close = pending.indexOf(ROW_CLOSE, start);
    }
    pending = pending.slice(start);
    if (pending.length > MAX_ROW_CHARACTERS) throw new Error(`An OpenDocument row is longer than ${MAX_ROW_CHARACTERS} characters`);
    searched = Math.max(0, pending.length - ROW_CLOSE.length);
  }
  decoder.decode();
  if (ROW_OPEN.test(pending)) throw new Error("The OpenDocument sheet ends in the middle of a row");
}

function readRow(xml: string): OdsRow {
  const open = xml.search(ROW_OPEN);
  if (open === -1) throw new Error("An OpenDocument row ends without having begun");
  const row: OdsRow = [];
  for (const cell of xml.slice(open).replace(ANNOTATION, "").matchAll(CELL)) {
    const attributes = cell[1] ?? "";
    const value = attribute(attributes, "office:date-value") ?? attribute(attributes, "office:value") ?? cellText(cell[2] ?? "");
    const repeated = Number(attribute(attributes, "table:number-columns-repeated") ?? "1");
    if (repeated > MAX_REPEATED_CELLS && value === "") continue;
    for (let count = 0; count < Math.min(repeated, MAX_REPEATED_CELLS); count += 1) row.push(value);
  }
  while (row.at(-1) === "") row.pop();
  return row;
}

function attribute(attributes: string, name: string): string | undefined {
  const start = attributes.indexOf(` ${name}="`);
  if (start === -1) return undefined;
  const from = start + name.length + 3;
  return decodeEntities(attributes.slice(from, attributes.indexOf('"', from)));
}

/** A cell's paragraphs on one line, with the runs of spaces the format writes as elements collapsed to one. */
function cellText(xml: string): string {
  if (xml === "") return "";
  const text = xml.replace(/<\/text:p>|<text:(?:s|tab|line-break)[\s/>][^>]*>?/g, " ").replace(/<[^>]*>/g, "");
  return decodeEntities(text).replace(/\s+/g, " ").trim();
}

const ENTITIES = new Map([
  ["amp", "&"],
  ["lt", "<"],
  ["gt", ">"],
  ["quot", '"'],
  ["apos", "'"],
]);

function decodeEntities(text: string): string {
  if (!text.includes("&")) return text;
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (whole, hexadecimal: string | undefined, decimal: string | undefined, name: string | undefined) => {
    if (hexadecimal !== undefined) return String.fromCodePoint(Number.parseInt(hexadecimal, 16));
    if (decimal !== undefined) return String.fromCodePoint(Number(decimal));
    return ENTITIES.get(name ?? "") ?? whole;
  });
}
