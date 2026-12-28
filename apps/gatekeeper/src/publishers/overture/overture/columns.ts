import { zstdDecompressSync } from "node:zlib";
import { GatekeeperError } from "#/index";
import { hybrid } from "#/parquet-levels";
import { ThriftInvalid, ThriftUnderflow, readStruct, readStructOf, type ThriftStruct } from "#/thrift";

/*
 * A Parquet reader for Overture's files: nested columns, data pages of both
 * versions, plain and dictionary encodings, Zstandard. It decodes one column chunk at a
 * time from bytes already read, into the levels Parquet stores (Dremel's
 * repetition and definition levels) and the values under them; `perRow` and
 * `listsOf` turn those into what each row says. Anything else a file might
 * hold is refused, not guessed at.
 */

/** Parquet's physical types this reader takes. */
const TYPE = { int32: 1, double: 5, byteArray: 6 } as const;
const PAGE = { data: 0, dictionary: 2, dataV2: 3 } as const;
const ENCODING = { plain: 0, plainDictionary: 2, rle: 3, rleDictionary: 8 } as const;
const CODEC_ZSTD = 6;
const REPETITION = { required: 0, optional: 1, repeated: 2 } as const;

/** Overture's row groups hold some 20,000 rows and its pages about 1 MiB; anything far larger is not one of its files. */
const MAX_PAGE_BYTES = 32 * 1024 * 1024;
/**
 * What a decompressed page may hold past the size it states, which is checked after. workerd's `zstdDecompressSync`
 * asks for one more output buffer when a page ends where a buffer does (at 65,536 bytes, for one), and refuses it if
 * that passes the limit, though nothing is written to it.
 */
const OUTPUT_SLACK_BYTES = 1024 * 1024;
const MAX_PAGE_VALUES = 4_000_000;

/** One leaf column of the schema. */
export interface Leaf {
  /** Its path, joined by dots: `speed_limits.list.element.max_speed.value`. */
  path: string;
  type: number;
  maxRepetition: number;
  maxDefinition: number;
  /** The definition level at which each step of the path is present, by the path up to it. */
  presentAt: ReadonlyMap<string, number>;
}

/** Where one row group keeps one column. */
export interface Chunk {
  leaf: Leaf;
  start: number;
  length: number;
  /** The smallest and largest value of a column of doubles, when the footer states them. */
  min?: number;
  max?: number;
}

export interface RowGroup {
  rows: number;
  chunks: ReadonlyMap<string, Chunk>;
}

export type Value = number | Uint8Array;

/** A decoded chunk: one entry per level pair, with the value where the definition level says there is one. */
export interface Column {
  leaf: Leaf;
  repetition: Uint8Array;
  definition: Uint8Array;
  values: (Value | undefined)[];
}

export function invalid(message: string): GatekeeperError {
  return new GatekeeperError(`Overture's Parquet: ${message}`, "invalid-response");
}

/** Runs a read of Thrift structs, turning the reader's own failures into the Gatekeeper's. */
function parsing<T>(what: string, read: () => T): T {
  try {
    return read();
  } catch (error) {
    if (error instanceof ThriftUnderflow || error instanceof ThriftInvalid) throw invalid(`${what} is malformed: ${error.message}`);
    throw error;
  }
}

/** The schema's leaves in file order, which is the order every row group lists its chunks in. */
function schemaLeaves(elements: readonly ThriftStruct[]): Leaf[] {
  const leaves: Leaf[] = [];
  let next = 1;
  const walk = (parent: string, repetition: number, definition: number, present: ReadonlyMap<string, number>, children: number, depth: number): void => {
    if (depth > 16) throw invalid("the schema is nested too deeply");
    for (let child = 0; child < children; child += 1) {
      const element = elements[next];
      next += 1;
      if (!element) throw invalid("the schema ends early");
      const path = parent === "" ? (element.string(4) ?? "") : `${parent}.${element.string(4) ?? ""}`;
      const kind = element.integer(3) ?? REPETITION.required;
      const maxRepetition = repetition + (kind === REPETITION.repeated ? 1 : 0);
      const maxDefinition = definition + (kind === REPETITION.required ? 0 : 1);
      const presentAt = new Map(present).set(path, maxDefinition);
      const nested = element.integer(5) ?? 0;
      if (nested > 0) walk(path, maxRepetition, maxDefinition, presentAt, nested, depth + 1);
      else leaves.push({ path, type: element.integer(1) ?? -1, maxRepetition, maxDefinition, presentAt });
    }
  };
  walk("", 0, 0, new Map(), elements[0]?.integer(5) ?? 0, 0);
  if (leaves.length === 0 || next !== elements.length) throw invalid("the schema does not add up");
  return leaves;
}

function statistic(bytes: Uint8Array | undefined): number | undefined {
  return bytes?.byteLength === 8 ? new DataView(bytes.buffer, bytes.byteOffset, 8).getFloat64(0, true) : undefined;
}

/**
 * Every row group of a file `size` bytes long, from its footer's metadata,
 * with the columns `wanted` names. A footer describes some 12,000 column
 * chunks, which decoded all at once would fill a Worker's memory, so each row
 * group's are let go as soon as the wanted ones are kept.
 */
export function parseFooter(metadata: Uint8Array, size: number, wanted: ReadonlySet<string>): RowGroup[] {
  return parsing("the footer", () => {
    const dataEnd = size - 8 - metadata.byteLength;
    const groups: RowGroup[] = [];
    let leaves: Leaf[] | undefined;
    readStructOf(metadata, 4, (group, before) => {
      leaves ??= schemaLeaves(before.structs(2));
      const columns = group.structs(1);
      if (columns.length !== leaves.length) throw invalid("a row group does not hold every column");
      const chunks = new Map<string, Chunk>();
      for (const [index, leaf] of leaves.entries()) if (wanted.has(leaf.path)) chunks.set(leaf.path, chunkOf(columns[index]!, leaf, dataEnd));
      groups.push({ rows: group.requiredInteger(3), chunks });
    });
    return groups;
  });
}

function chunkOf(column: ThriftStruct, leaf: Leaf, dataEnd: number): Chunk {
  const meta = column.struct(3);
  if (!meta || column.has(1)) throw invalid(`column ${leaf.path} is not in the file`);
  const codec = meta.requiredInteger(4);
  if (codec !== CODEC_ZSTD) throw invalid(`column ${leaf.path} is compressed with codec ${codec}, which is not read`);
  const data = meta.requiredInteger(9);
  const dictionary = meta.integer(11);
  const start = dictionary !== undefined && dictionary >= 4 && dictionary < data ? dictionary : data;
  const length = meta.requiredInteger(7);
  if (start < 4 || length <= 0 || start + length > dataEnd) throw invalid(`column ${leaf.path} lies outside the file`);
  const chunk: Chunk = { leaf, start, length };
  const statistics = leaf.type === TYPE.double ? meta.struct(12) : undefined;
  const min = statistic(statistics?.binary(6));
  const max = statistic(statistics?.binary(5));
  if (min !== undefined && max !== undefined) Object.assign(chunk, { min, max });
  return chunk;
}

/** Decodes a whole column chunk of a row group of `rows` rows. */
export function decodeColumn(bytes: Uint8Array, leaf: Leaf, rows: number): Column {
  const repetition: Uint8Array[] = [];
  const definition: Uint8Array[] = [];
  const values: (Value | undefined)[] = [];
  let dictionary: Value[] | undefined;
  let offset = 0;
  while (offset < bytes.byteLength) {
    const { struct: header, end } = parsing("a page header", () => readStruct(bytes, offset));
    const page = pageHeader(header, leaf);
    if (end + page.compressed > bytes.byteLength) throw invalid(`a page of ${leaf.path} runs past its column`);
    const stored = bytes.subarray(end, end + page.compressed);
    offset = end + page.compressed;
    if (page.type === PAGE.dictionary) {
      dictionary = plain(decompress(stored, page.uncompressed, leaf), 0, page.count, leaf);
      continue;
    }
    // Version 2 keeps the levels outside what is compressed, and states how long they are.
    const split = page.levels;
    const payload = split ? stored.subarray(split.repetition + split.definition) : decompress(stored, page.uncompressed, leaf);
    const repetitions = split ? unprefixedLevels(stored, 0, split.repetition, page.count, leaf.maxRepetition) : levels(payload, 0, page.count, leaf.maxRepetition, leaf);
    const definitions = split
      ? unprefixedLevels(stored, split.repetition, split.definition, page.count, leaf.maxDefinition)
      : levels(payload, repetitions.end, page.count, leaf.maxDefinition, leaf);
    const body = split ? (split.compressed ? decompress(payload, page.uncompressed - split.repetition - split.definition, leaf) : payload) : payload;
    let present = 0;
    for (const level of definitions.levels) if (level === leaf.maxDefinition) present += 1;
    const encoded = pageValues(body, split ? 0 : definitions.end, present, page.encoding, dictionary, leaf);
    let value = 0;
    for (const level of definitions.levels) {
      values.push(level === leaf.maxDefinition ? encoded[value] : undefined);
      if (level === leaf.maxDefinition) value += 1;
    }
    repetition.push(repetitions.levels);
    definition.push(definitions.levels);
  }
  const column: Column = { leaf, repetition: concatenate(repetition), definition: concatenate(definition), values };
  let read = 0;
  for (const level of column.repetition) if (level === 0) read += 1;
  if (read !== rows) throw invalid(`column ${leaf.path} holds ${read} rows of a row group of ${rows}`);
  return column;
}

interface PageHeader {
  type: number;
  uncompressed: number;
  compressed: number;
  /** Its level pairs, or a dictionary's values. */
  count: number;
  encoding: number;
  /** A version 2 page's levels, in bytes, and whether its values are compressed. */
  levels?: { repetition: number; definition: number; compressed: boolean };
}

function pageHeader(header: ThriftStruct, leaf: Leaf): PageHeader {
  const page = parsing("a page header", (): PageHeader => {
    const type = header.requiredInteger(1);
    const sizes = { type, uncompressed: header.requiredInteger(2), compressed: header.requiredInteger(3) };
    const detail = header.struct(type === PAGE.data ? 5 : type === PAGE.dictionary ? 7 : 8);
    if (!detail) throw invalid(`page type ${type} of ${leaf.path} is not read`);
    if (type !== PAGE.dataV2) return { ...sizes, count: detail.requiredInteger(1), encoding: detail.requiredInteger(2) };
    const levels = { repetition: detail.requiredInteger(6), definition: detail.requiredInteger(5), compressed: detail.boolean(7) ?? true };
    return { ...sizes, count: detail.requiredInteger(1), encoding: detail.requiredInteger(4), levels };
  });
  const outside = page.levels ? page.levels.repetition + page.levels.definition : 0;
  if (page.uncompressed < outside || page.uncompressed > MAX_PAGE_BYTES || page.compressed < outside || page.count < 0 || page.count > MAX_PAGE_VALUES)
    throw invalid(`a page of ${leaf.path} is not one this reader takes`);
  return page;
}

function decompress(bytes: Uint8Array, expected: number, leaf: Leaf): Uint8Array {
  let output: Uint8Array;
  try {
    output = zstdDecompressSync(bytes, { maxOutputLength: expected + OUTPUT_SLACK_BYTES });
  } catch (error) {
    throw invalid(`a page of ${leaf.path} does not decompress: ${error instanceof Error ? error.message : "unknown failure"}`);
  }
  if (output.byteLength !== expected) throw invalid(`a page of ${leaf.path} is not the size it states`);
  return output;
}

interface PageLevels {
  levels: Uint8Array;
  /** Where what follows them begins. */
  end: number;
}

/** One page's levels of one kind, which are left out when every one of them would be zero. */
function levels(bytes: Uint8Array, offset: number, count: number, max: number, leaf: Leaf): PageLevels {
  const output = new Uint8Array(count);
  if (max === 0) return { levels: output, end: offset };
  if (offset + 4 > bytes.byteLength) throw invalid(`a page of ${leaf.path} has no levels`);
  const end = offset + 4 + new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0, true);
  if (end > bytes.byteLength) throw invalid(`the levels of ${leaf.path} overrun their page`);
  hybrid(bytes, offset + 4, end, 32 - Math.clz32(max), output);
  return { levels: output, end };
}

/** The same levels as a version 2 page keeps them: without their length, which its header states. */
function unprefixedLevels(bytes: Uint8Array, start: number, length: number, count: number, max: number): PageLevels {
  const output = new Uint8Array(count);
  if (max > 0) hybrid(bytes, start, start + length, 32 - Math.clz32(max), output);
  return { levels: output, end: start + length };
}

function pageValues(bytes: Uint8Array, offset: number, count: number, encoding: number, dictionary: Value[] | undefined, leaf: Leaf): Value[] {
  if (encoding === ENCODING.plain) return plain(bytes, offset, count, leaf);
  if (encoding !== ENCODING.plainDictionary && encoding !== ENCODING.rleDictionary) throw invalid(`encoding ${encoding} of ${leaf.path} is not read`);
  if (count === 0) return [];
  const width = bytes[offset];
  if (width === undefined || width > 32) throw invalid(`the dictionary indices of ${leaf.path} are malformed`);
  const indices = new Uint32Array(count);
  hybrid(bytes, offset + 1, bytes.byteLength, width, indices);
  return Array.from(indices, (index) => {
    const value = dictionary?.[index];
    if (value === undefined) throw invalid(`a dictionary index of ${leaf.path} is out of range`);
    return value;
  });
}

function plain(bytes: Uint8Array, start: number, count: number, leaf: Leaf): Value[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const values: Value[] = [];
  let offset = start;
  const take = (length: number): number => {
    const at = offset;
    if (at + length > bytes.byteLength) throw invalid(`the values of ${leaf.path} run past their page`);
    offset += length;
    return at;
  };
  for (let index = 0; index < count; index += 1) {
    if (leaf.type === TYPE.byteArray) {
      const length = view.getUint32(take(4), true);
      const at = take(length);
      values.push(bytes.subarray(at, at + length));
    } else if (leaf.type === TYPE.double) values.push(view.getFloat64(take(8), true));
    else if (leaf.type === TYPE.int32) values.push(view.getInt32(take(4), true));
    else throw invalid(`column ${leaf.path} has type ${leaf.type}, which is not read`);
  }
  return values;
}

function concatenate(parts: readonly Uint8Array[]): Uint8Array {
  if (parts.length === 1) return parts[0]!;
  const output = new Uint8Array(parts.reduce((total, part) => total + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.byteLength;
  }
  return output;
}

/** What a column that never repeats holds in each row. */
export function perRow(column: Column): readonly (Value | undefined)[] {
  if (column.leaf.maxRepetition !== 0) throw invalid(`column ${column.leaf.path} repeats`);
  return column.values;
}

/** One element of a row's list: how deep its first entry is defined, and every value under it. */
export interface ListElement {
  definition: number;
  values: (Value | undefined)[];
}

/**
 * A repeating column as the elements each of `wanted` (row numbers, in order)
 * has in its outermost list: every column under one list gives a row the same
 * number of elements, in the same order, so they can be read side by side. A
 * row whose list is null or empty has none.
 */
export function listsOf(column: Column, wanted: readonly number[]): ListElement[][] {
  const { leaf } = column;
  const list = [...leaf.presentAt].find(([path]) => path.endsWith(".list"));
  if (!list) throw invalid(`column ${leaf.path} is not in a list`);
  const lists: ListElement[][] = wanted.map(() => []);
  let row = -1;
  let next = 0;
  column.repetition.forEach((repetition, index) => {
    if (repetition === 0) row += 1;
    while (next < wanted.length && wanted[next]! < row) next += 1;
    const definition = column.definition[index]!;
    if (wanted[next] !== row || definition < list[1]) return;
    if (repetition <= 1) lists[next]!.push({ definition, values: [column.values[index]] });
    else lists[next]!.at(-1)?.values.push(column.values[index]);
  });
  return lists;
}

const decoder = new TextDecoder();

export function text(value: Value | undefined): string | null {
  return value instanceof Uint8Array ? decoder.decode(value) : null;
}

export function number(value: Value | undefined): number | null {
  return value === undefined || value instanceof Uint8Array ? null : value;
}
