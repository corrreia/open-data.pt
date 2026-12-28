import { GatekeeperError, readBoundedResponse, upstreamResponseError } from "#/index";
import { invalid, parseFooter, type Chunk, type RowGroup } from "./columns";

/** Overture's public bucket on Amazon S3, read anonymously over HTTPS. */
export const OVERTURE_BUCKET_ORIGIN = "https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com";

const MIB = 1024 * 1024;
const LISTING_MAX_BYTES = 4 * MIB;
/** The longest footer in the December 2026 release is 4 MB. */
const MAX_FOOTER_BYTES = 16 * MIB;
/** One request's most: a row group's geometry column is about 3 MB. */
const MAX_RANGE_BYTES = 48 * MIB;
/** A release is uploaded over a few hours: one whose newest file is younger than this may still be missing some. */
const SETTLED_AFTER_MS = 12 * 60 * 60 * 1000;
/** A Worker keeps six connections open at once, and each footer is 2 to 4 MB of its 128. */
const FOOTERS_AT_ONCE = 4;
/** Hundreds of requests make one collection, so one dropped connection must not lose it. */
const ATTEMPTS = 3;
const RETRY_AFTER_MS = 500;

export interface ReleaseFile {
  key: string;
  size: number;
  etag: string;
  lastModified: string;
}

/** One theme's files in one release. */
export interface Release {
  name: string;
  files: ReleaseFile[];
}

/** What a read of the bucket may still take, and what it has taken. */
export interface ReadBudget {
  remainingBytes: number;
  requests: number;
}

/** A place on the map, in degrees. */
export interface Box {
  west: number;
  south: number;
  east: number;
  north: number;
}

/** The mainland, Madeira with the Selvagens, and the Azores: which row groups are worth reading. What falls on Portugal is decided row by row. */
export const PORTUGAL_BOXES: readonly Box[] = [
  { west: -9.6, south: 36.9, east: -6.1, north: 42.2 },
  { west: -17.4, south: 30, east: -15.8, north: 33.2 },
  { west: -31.4, south: 36.8, east: -24.9, north: 39.85 },
];

/** XML's five entities: S3 writes an ETag's quotes as `&quot;`. */
const ENTITIES: ReadonlyMap<string, string> = new Map([
  ["quot", '"'],
  ["amp", "&"],
  ["lt", "<"],
  ["gt", ">"],
  ["apos", "'"],
]);

function element(xml: string, name: string): string | undefined {
  return new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml)?.[1]?.replace(/&(quot|amp|lt|gt|apos);/g, (_, entity: string) => ENTITIES.get(entity) ?? "");
}

async function list(origin: string, parameters: Record<string, string>, fetcher: typeof fetch): Promise<string> {
  const url = new URL("/", origin);
  url.searchParams.set("list-type", "2");
  for (const [name, value] of Object.entries(parameters)) url.searchParams.set(name, value);
  const response = await fetcher(url, { headers: { Accept: "application/xml" } });
  if (!response.ok) throw upstreamResponseError(response, `Overture's bucket listing returned HTTP ${response.status}`);
  const xml = new TextDecoder().decode(await readBoundedResponse(response, LISTING_MAX_BYTES, "Overture's bucket listing"));
  if (!/<ListBucketResult[\s>]/.test(xml)) throw new GatekeeperError("Overture's bucket did not answer with a listing", "invalid-response");
  // A thousand keys fit in a page, and a theme has a few hundred files at most.
  if (element(xml, "IsTruncated") === "true") throw new GatekeeperError("Overture's bucket listing runs past one page", "invalid-response");
  return xml;
}

/**
 * The newest release whose upload has settled, with one theme's files. The
 * bucket keeps the last two monthly releases, so while one is being uploaded
 * the one before it is still whole.
 */
export async function newestRelease(origin: string, theme: string, now: Date, fetcher: typeof fetch): Promise<Release> {
  const releases = await list(origin, { prefix: "release/", delimiter: "/" }, fetcher);
  const names = [...releases.matchAll(/<Prefix>release\/(\d{4}-\d{2}-\d{2}\.\d+)\/<\/Prefix>/g)].map((match) => match[1]!).sort();
  for (const name of names.toReversed()) {
    const files = parseFiles(await list(origin, { prefix: `release/${name}/${theme}/` }, fetcher));
    if (files.length > 0 && files.every((file) => now.getTime() - Date.parse(file.lastModified) >= SETTLED_AFTER_MS)) return { name, files };
  }
  throw new GatekeeperError("Overture's bucket lists no finished release", "invalid-response");
}

function parseFiles(xml: string): ReleaseFile[] {
  const files: ReleaseFile[] = [];
  for (const [, contents] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
    const key = element(contents!, "Key");
    if (!key?.endsWith(".parquet")) continue;
    const size = Number(element(contents!, "Size"));
    const etag = element(contents!, "ETag");
    const lastModified = element(contents!, "LastModified");
    if (!Number.isSafeInteger(size) || size < 12 || !etag || !lastModified || Number.isNaN(Date.parse(lastModified)))
      throw new GatekeeperError(`Overture's listing of ${key} is incomplete`, "invalid-response");
    files.push({ key, size, etag, lastModified: new Date(lastModified).toISOString() });
  }
  return files;
}

/** One range of a file, bound to the version the listing named, and asked for again when the connection fails. */
export async function readRange(origin: string, file: ReleaseFile, start: number, length: number, budget: ReadBudget, fetcher: typeof fetch): Promise<Uint8Array> {
  if (length <= 0 || length > MAX_RANGE_BYTES) throw invalid(`a range of ${length} bytes is not one this reader asks for`);
  budget.remainingBytes -= length;
  if (budget.remainingBytes < 0) throw new GatekeeperError("Reading Overture's files exceeded this collection's source budget", "response-too-large");
  const end = start + length - 1;
  for (let attempt = 1; ; attempt += 1) {
    budget.requests += 1;
    try {
      const response = await fetcher(new URL(`/${file.key}`, origin), { headers: { Range: `bytes=${start}-${end}`, "If-Match": file.etag } });
      if (response.status !== 206) {
        await response.body?.cancel();
        throw upstreamResponseError(response, `Overture's bucket answered a range of ${file.key} with HTTP ${response.status}`);
      }
      const bytes = await readBoundedResponse(response, length, "A range of Overture's files");
      if (bytes.byteLength !== length) throw new GatekeeperError(`Overture's bucket cut a range of ${file.key} short`, "upstream-error");
      return bytes;
    } catch (error) {
      // What this library or the publisher's client refused is final; an upstream that failed is asked again.
      if (attempt === ATTEMPTS || (error instanceof GatekeeperError && error.code !== "upstream-error")) throw error;
      await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS * attempt));
    }
  }
}

/** The columns that say where a row group's rows are. */
const BOUNDS = ["bbox.xmin", "bbox.ymin", "bbox.xmax", "bbox.ymax"] as const;

/** A row group that may hold rows of Portugal, and the file it is in. */
export interface PlacedRowGroup {
  file: ReleaseFile;
  group: RowGroup;
}

/**
 * Every row group whose bounding box meets Portugal, with where its `paths` are. Which file holds a place
 * changes with every release and nothing in the bucket says it, so every
 * file's footer is read: 258 MB in 128 files for the roads, once a release.
 */
export async function rowGroupsInPortugal(
  origin: string,
  files: readonly ReleaseFile[],
  paths: readonly string[],
  budget: ReadBudget,
  fetcher: typeof fetch,
): Promise<PlacedRowGroup[]> {
  const found: PlacedRowGroup[][] = files.map(() => []);
  const wanted = new Set([...paths, ...BOUNDS]);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < files.length) {
      const index = next;
      next += 1;
      const file = files[index]!;
      const tail = await readRange(origin, file, file.size - 8, 8, budget, fetcher);
      const length = new DataView(tail.buffer, tail.byteOffset, 4).getUint32(0, true);
      if (new TextDecoder().decode(tail.subarray(4)) !== "PAR1" || length === 0 || length > MAX_FOOTER_BYTES || length + 12 > file.size) throw invalid(`${file.key} has no footer`);
      const groups = parseFooter(await readRange(origin, file, file.size - 8 - length, length, budget, fetcher), file.size, wanted);
      found[index] = groups.filter((group) => PORTUGAL_BOXES.some((box) => meets(group, box))).map((group) => ({ file, group }));
    }
  };
  await Promise.all(Array.from({ length: FOOTERS_AT_ONCE }, worker));
  return found.flat();
}

function meets(group: RowGroup, box: Box): boolean {
  const [west, south, east, north] = BOUNDS.map((path) => group.chunks.get(path));
  // A file without these statistics cannot be searched: reading none of it would look like Portugal having no roads.
  if (west?.min === undefined || south?.min === undefined || east?.max === undefined || north?.max === undefined) throw invalid("a row group does not state where it is");
  return west.min <= box.east && east.max >= box.west && south.min <= box.north && north.max >= box.south;
}

/** Several columns of one row group, in one request: they are neighbours in the file, and what lies between them is small. */
export async function readChunks(
  origin: string,
  { file, group }: PlacedRowGroup,
  paths: readonly string[],
  budget: ReadBudget,
  fetcher: typeof fetch,
): Promise<Map<string, { chunk: Chunk; bytes: Uint8Array }>> {
  const chunks = paths.map((path) => {
    const chunk = group.chunks.get(path);
    if (!chunk) throw invalid(`the file has no column ${path}`);
    return chunk;
  });
  const start = Math.min(...chunks.map((chunk) => chunk.start));
  const end = Math.max(...chunks.map((chunk) => chunk.start + chunk.length));
  const bytes = await readRange(origin, file, start, end - start, budget, fetcher);
  return new Map(chunks.map((chunk) => [chunk.leaf.path, { chunk, bytes: bytes.subarray(chunk.start - start, chunk.start - start + chunk.length) }]));
}
