/**
 * The named tools at /mcp/tools: the public API as a few fixed, read-only
 * operations, each with its own arguments, for the assistants' directories.
 *
 * /mcp hands a model two tools that run its own code, which suits coding
 * agents. ChatGPT's directory refuses a generic executor (every operation must
 * be a tool of its own, declared for review), and Claude's asks every tool for
 * a title and a read-only hint, so what those directories list is this server.
 * Nothing here runs a model's code. Answers are data with no interface of
 * their own, so they read the same in a phone app as on the web.
 *
 * A model cannot sort or trim what it reads here as it can in code, so the
 * tools do: records can be ordered by a field, outlines are left out unless
 * asked for, and an answer too long for a conversation is cut and says so.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  AllRecordsSchema,
  CoverageSchema,
  FeedResponseSchema,
  FieldSchema,
  HistoryPageSchema,
  MAX_FILTERS,
  MCP_SERVER_NAME,
  MCP_SERVER_VERSION,
  ProductSchema,
  RecordListSchema,
  RecordSchema,
  RoleSchema,
  SeriesPointListSchema,
  SeriesPointSchema,
  SeriesSummarySchema,
  SummaryCoverageSchema,
  SummaryResolutionSchema,
  SummarySeriesSchema,
  TOPIC_NAMES,
  TermSchema,
  type Product,
} from "@open-data-pt/api";
import { asNumber, type JsonObject, type JsonValue } from "@open-data-pt/contract";
import { z } from "zod";

import { readCatalog, type Listing } from "#/pages/markdown";

/** Where the named tools answer, beside the code-running server at /mcp. */
export const MCP_TOOLS_PATH = "/mcp/tools";

/** The longest answer, in characters of JSON: about 6,000 tokens, as /mcp cuts its own. */
export const MAX_ANSWER_CHARS = 24_000;
/** What an answer says about its dataset besides the rows, kept out of the rows' share. */
const ENVELOPE_CHARS = 2_000;
const MAX_ROW_CHARS = MAX_ANSWER_CHARS - ENVELOPE_CHARS;
const MAX_ROWS = 200;
/** Series named when a summary leaves some out, so the next call can ask for one. */
const MAX_NAMED_SERIES = 50;
const MAX_DESCRIPTION_CHARS = 300;

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

/** An API answer past what a tool or sandbox code may be handed; asking for fewer rows can bring it under. */
export class AnswerTooLarge extends Error {}

/** Reads one API path with its query, as any client would; a failed read throws with the API's own words. */
export type ToolRead = (path: string, query?: Record<string, string | number | string[] | undefined>) => Promise<JsonValue>;

const slugInput = z.string().min(1).describe("The dataset's slug, from find_datasets.");
const timeInput = (what: string) => z.iso.datetime({ offset: true }).describe(`${what}, as an ISO 8601 date-time such as 2026-01-31T00:00:00Z.`);
const limitInput = z.int().min(1).max(MAX_ROWS).default(50).describe("Most rows to return. Fewer come back when rows are long.");
const cursorInput = z.string().optional().describe("nextCursor from the previous answer, to read on. Leave every other argument unchanged.");
const fieldsInput = z.array(z.string()).optional().describe("Only these field ids, to keep the answer short. Outlines (geometry fields) come back only when named here.");

/** Said with every answer: whose data it is, and how fresh. */
const sourceSchema = z.object({
  slug: z.string(),
  title: z.string(),
  page: z.string().describe("The dataset's page on open-data.pt."),
  attribution: z.string().nullable().describe("The credit the publisher asks for."),
  licence: TermSchema.nullable(),
  updatedAt: z.string(),
  stale: z.boolean().describe("True when the source has not been collected as recently as it should."),
});
type Source = z.infer<typeof sourceSchema>;

const foundSchema = z.object({
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  role: RoleSchema,
  publisher: z.string(),
  topics: z.array(z.string()),
  rowCount: z.number(),
  updatedAt: z.string(),
  stale: z.boolean(),
});

export function namedToolsServer(origin: string, read: ToolRead): McpServer {
  const server = new McpServer(
    {
      name: MCP_SERVER_NAME,
      title: MCP_SERVER_NAME,
      version: MCP_SERVER_VERSION,
      websiteUrl: origin,
      icons: [
        { src: `${origin}/favicon.svg`, mimeType: "image/svg+xml", sizes: ["any"] },
        { src: `${origin}/apple-touch-icon.png`, mimeType: "image/png", sizes: ["180x180"] },
      ],
    },
    {
      instructions:
        "Read-only access to Portuguese public data collected from the institutions that publish it. Start with find_datasets; a dataset's role says which tool reads it: read_series and summarize_series for time-series, read_records for every other role, read_events for the past of an event-log. Each answer names the publisher's attribution and licence.",
    },
  );

  const productOf = async (slug: string): Promise<Product> => ProductSchema.parse(await read(`/api/products/${encodeURIComponent(slug)}`));
  const sourceOf = (product: Product): Source => ({
    slug: product.slug,
    title: product.title,
    page: `${origin}/product/?slug=${encodeURIComponent(product.slug)}`,
    attribution: product.attribution,
    licence: product.licence,
    updatedAt: product.updatedAt,
    stale: product.stale,
  });

  server.registerTool(
    "find_datasets",
    {
      title: "Find datasets",
      description:
        "Search the catalog of Portuguese public datasets by words and topic: weather and warnings, civil-protection occurrences, public transport, electricity, fuel prices, hospitals, statistics, air and water quality, boundaries. Returns each match's slug, which the other tools take, and its role, which says how to read it. Titles are in English or Portuguese, so try both when nothing fits.",
      inputSchema: {
        query: z.string().min(1).describe('Words to look for, such as "gasóleo station prices" or "weather warnings".'),
        topic: z.enum(topicKeys()).optional().describe("Only datasets about this topic."),
        limit: z.int().min(1).max(30).default(10),
      },
      outputSchema: { matched: z.number().describe("How many datasets matched, of which the best are listed."), datasets: z.array(foundSchema) },
      annotations: READ_ONLY,
    },
    async ({ query, topic, limit }) => {
      const listings = await readCatalog({ api: async (path) => Response.json(await read(path)) });
      const ranked = rankListings(
        listings.filter(({ feed }) => topic === undefined || feed.topics.includes(topic)),
        query,
      );
      return answer({ matched: ranked.length, datasets: ranked.slice(0, limit).map(foundOf) });
    },
  );

  server.registerTool(
    "get_dataset",
    {
      title: "Describe a dataset",
      description:
        "Get one dataset's full description: its fields with their types and units, how often it is collected, how fresh it is, who publishes it and under which licence.",
      inputSchema: { slug: slugInput },
      outputSchema: {
        source: sourceSchema,
        description: z.string(),
        role: RoleSchema,
        rowCount: z.number(),
        cadenceSeconds: z.number(),
        fields: z.array(FieldSchema),
        publisher: TermSchema,
        topics: z.array(z.string()),
        parquet: z.string().nullable().describe("Every current record as one Parquet file to download; none for a time series."),
      },
      annotations: READ_ONLY,
    },
    async ({ slug }) => {
      const product = await productOf(slug);
      const feed = FeedResponseSchema.parse(await read(`/api/feeds/${encodeURIComponent(product.feedId)}`)).data;
      return answer({
        source: sourceOf(product),
        description: product.description,
        role: product.role,
        rowCount: product.rowCount,
        cadenceSeconds: product.cadenceSeconds,
        fields: product.schema.fields,
        publisher: feed.publisher,
        topics: feed.topics,
        parquet: product.role === "time-series" ? null : `${origin}/api/products/${encodeURIComponent(product.slug)}.parquet`,
      });
    },
  );

  server.registerTool(
    "read_records",
    {
      title: "Read records",
      description:
        "Read the current records of a dataset whose role is reference, current-state, event-log or summary. Filter by field values or by area, and order by a field to get the highest, lowest or latest. Without sortBy, an answer with a nextCursor has more to read, even when it holds no records.",
      inputSchema: {
        slug: slugInput,
        where: z
          .array(z.string().regex(/^[^:]+:.*$/, "Write each filter as field:value"))
          .max(MAX_FILTERS)
          .optional()
          .describe('Exact matches as field:value on text fields, all of which must hold, such as ["municipality:Lisboa"]. Values are case-sensitive.'),
        bbox: z.string().optional().describe("Only records inside minLon,minLat,maxLon,maxLat in degrees, for datasets with coordinates."),
        sortBy: z.string().optional().describe("Order every matching record by this field id and return the first ones."),
        descending: z.boolean().default(false).describe("With sortBy, the highest or latest first."),
        fields: fieldsInput,
        limit: limitInput,
        cursor: cursorInput,
      },
      outputSchema: {
        source: sourceSchema,
        records: z.array(RecordSchema),
        matched: z.number().optional().describe("With sortBy, how many records matched, of which the first are listed."),
        nextCursor: z.string().optional(),
        leftOut: z.array(z.string()).describe("Outline fields left out of the records; name them in fields to get them."),
      },
      annotations: READ_ONLY,
    },
    async ({ slug, where, bbox, sortBy, descending, fields, limit, cursor }) => {
      const product = await productOf(slug);
      if (product.role === "time-series") throw new Error(`${slug} is a time series: read it with read_series or summarize_series.`);
      const columns = columnsOf(product, fields);
      const path = `/api/products/${encodeURIComponent(slug)}/records`;
      if (sortBy === undefined) {
        const page = await fittingPage(limit, columns.pick, async (size) => {
          const { data, nextCursor } = RecordListSchema.parse(await read(path, { where, bbox, limit: size, cursor }));
          return { rows: data, nextCursor };
        });
        return answer({ source: sourceOf(product), records: page.rows, nextCursor: page.nextCursor, leftOut: columns.leftOut });
      }
      if (cursor !== undefined) throw new Error("A sorted read has no pages: leave cursor out, and narrow it with where or bbox instead.");
      const order = knownField(product, sortBy);
      const { data } = AllRecordsSchema.parse(await wholeRead(read(`${path}/all`, { where, bbox })));
      const sorted = sortRecords(data, order, descending).slice(0, limit).map(columns.pick);
      return answer({ source: sourceOf(product), records: fitting(sorted), matched: data.length, leftOut: columns.leftOut });
    },
  );

  server.registerTool(
    "read_series",
    {
      title: "Read recent time-series points",
      description:
        "Read the most recent points of a time-series dataset, newest first, each with its series key, dimensions, value and unit. Use it for the latest values and to learn which series a dataset has; for weeks, months or years use summarize_series.",
      inputSchema: {
        slug: slugInput,
        seriesKey: z.string().optional().describe("Only this series."),
        from: timeInput("Earliest time").optional(),
        to: timeInput("Latest time").optional(),
        limit: limitInput,
      },
      outputSchema: { source: sourceSchema, points: z.array(SeriesPointSchema), truncated: z.boolean().describe("True when older points were cut for length.") },
      annotations: READ_ONLY,
    },
    async ({ slug, seriesKey, from, to, limit }) => {
      const product = seriesProduct(await productOf(slug));
      const { data } = SeriesPointListSchema.parse(await read(`/api/products/${encodeURIComponent(slug)}/series`, { seriesKey, from, to, limit }));
      const points = fitting(data);
      return answer({ source: sourceOf(product), points, truncated: points.length < data.length });
    },
  );

  server.registerTool(
    "summarize_series",
    {
      title: "Summarize a time series",
      description:
        "Get the count, mean, lowest and highest value of a time-series dataset per hour, Lisbon day or Lisbon month between two times. Use it for trends and comparisons over days, months or years.",
      inputSchema: {
        slug: slugInput,
        from: timeInput("Start, included"),
        to: timeInput("End, excluded"),
        resolution: SummaryResolutionSchema.optional().describe("Left out, it follows the length of the window."),
        seriesKeys: z.array(z.string()).max(10).optional().describe("Only these series, from read_series."),
      },
      outputSchema: {
        source: sourceSchema,
        resolution: SummaryResolutionSchema,
        timeZone: z.string(),
        coverage: SummaryCoverageSchema,
        series: z.array(SummarySeriesSchema),
        seriesLeftOut: z.number().describe("Series cut for length."),
        leftOutKeys: z.array(z.string()).describe("Keys of the series cut, to ask for in seriesKeys."),
      },
      annotations: READ_ONLY,
    },
    async ({ slug, from, to, resolution, seriesKeys }) => {
      const product = seriesProduct(await productOf(slug));
      const summary = SeriesSummarySchema.parse(await read(`/api/products/${encodeURIComponent(slug)}/series/summary`, { from, to, resolution, seriesKey: seriesKeys }));
      // The keys of what is cut are part of the answer, so they come out of the same share.
      const shown = fitting(summary.series, MAX_ROW_CHARS - 6_000);
      const cut = summary.series.slice(shown.length).map((series) => series.seriesKey);
      if (shown.length === 0 && cut.length > 0) throw new Error("One series is too long for an answer at this resolution: ask for a shorter window or a coarser resolution.");
      return answer({
        source: sourceOf(product),
        resolution: summary.resolution,
        timeZone: summary.timeZone,
        coverage: summary.coverage,
        series: shown,
        seriesLeftOut: cut.length,
        leftOutKeys: fitting(cut.slice(0, MAX_NAMED_SERIES), 5_000),
      });
    },
  );

  const eventsPage = HistoryPageSchema(RecordSchema);
  server.registerTool(
    "read_events",
    {
      title: "Read past events",
      description:
        "Read what happened in an event-log dataset, such as warnings or occurrences, between two times at most 366 days apart. The answer's coverage says whether the whole window was being collected.",
      inputSchema: { slug: slugInput, from: timeInput("Start, included"), to: timeInput("End, excluded"), fields: fieldsInput, limit: limitInput, cursor: cursorInput },
      outputSchema: {
        source: sourceSchema,
        events: z.array(RecordSchema),
        coverage: CoverageSchema,
        nextCursor: z.string().optional(),
        leftOut: z.array(z.string()).describe("Outline fields left out of the events; name them in fields to get them."),
      },
      annotations: READ_ONLY,
    },
    async ({ slug, from, to, fields, limit, cursor }) => {
      const product = await productOf(slug);
      if (product.role !== "event-log") throw new Error(`${slug} is not an event log: its role is ${product.role}.`);
      const columns = columnsOf(product, fields);
      const page = await fittingPage(limit, columns.pick, async (size) => {
        const { data, nextCursor, coverage } = eventsPage.parse(await read(`/api/products/${encodeURIComponent(slug)}/events`, { from, to, limit: size, cursor }));
        return { rows: data, nextCursor: nextCursor ?? undefined, coverage };
      });
      return answer({ source: sourceOf(product), events: page.rows, coverage: page.coverage, nextCursor: page.nextCursor, leftOut: columns.leftOut });
    },
  );

  return server;
}

/* ---------- Choosing datasets ---------- */

function topicKeys(): [string, ...string[]] {
  const [first = "", ...rest] = Object.keys(TOPIC_NAMES);
  return [first, ...rest];
}

/** Lower case without accents, so "gasoleo" finds "Gasóleo". */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** The listings that hold any of the words, those with the most of them first, and a word in the title counting above one in the description. */
export function rankListings(listings: Listing[], query: string): Listing[] {
  const words = [...new Set(plain(query).split(/[^\p{L}\p{N}]+/u))].filter((word) => word.length > 1);
  return listings
    .map((listing) => {
      const { product, feed } = listing;
      const name = plain(`${product.title} ${product.slug}`);
      const about = plain(`${feed.title} ${feed.publisher.name} ${feed.publisher.id} ${feed.topics.join(" ")}`);
      const rest = plain(`${product.description} ${feed.description}`);
      let hits = 0;
      let score = 0;
      for (const word of words) {
        const weight = name.includes(word) ? 3 : about.includes(word) ? 2 : rest.includes(word) ? 1 : 0;
        if (weight > 0) hits += 1;
        score += weight;
      }
      return { listing, hits, score };
    })
    .filter(({ hits }) => hits > 0)
    .sort((a, b) => b.hits - a.hits || b.score - a.score || a.listing.product.title.length - b.listing.product.title.length)
    .map(({ listing }) => listing);
}

function foundOf({ product, feed }: Listing): z.infer<typeof foundSchema> {
  const { description } = product;
  return {
    slug: product.slug,
    title: product.title,
    description: description.length > MAX_DESCRIPTION_CHARS ? `${description.slice(0, MAX_DESCRIPTION_CHARS)}…` : description,
    role: product.role,
    publisher: feed.publisher.name,
    topics: feed.topics,
    rowCount: product.rowCount,
    updatedAt: product.updatedAt,
    stale: product.stale,
  };
}

function seriesProduct(product: Product): Product {
  if (product.role !== "time-series") throw new Error(`${product.slug} is not a time series: read it with read_records.`);
  return product;
}

/* ---------- Shaping rows ---------- */

interface Columns {
  pick: (record: JsonObject) => JsonObject;
  leftOut: string[];
}

type FieldNames = Pick<Product["schema"]["fields"][number], "id" | "name">;

/** The field asked for, by id or by name. */
function knownField(product: Product, asked: string): FieldNames {
  const { fields } = product.schema;
  const found = fields.find((field) => field.id === asked || field.name === asked);
  if (found === undefined) throw new Error(`${product.slug} has no field ${asked}. Its fields: ${fields.map((field) => field.id).join(", ")}.`);
  return found;
}

/** What records may carry these fields under: their name or, for some sources, their id. */
const recordKeys = (fields: FieldNames[]) => new Set(fields.flatMap((field) => [field.name, field.id]));

/** The fields asked for, or every field but the outlines, which run to thousands of coordinates. */
function columnsOf(product: Product, fields: string[] | undefined): Columns {
  if (fields !== undefined && fields.length > 0) {
    const wanted = recordKeys(fields.map((name) => knownField(product, name)));
    return { pick: (record) => Object.fromEntries(Object.entries(record).filter(([name]) => wanted.has(name))), leftOut: [] };
  }
  const outlines = product.schema.fields.filter((field) => field.type === "geometry");
  const unwanted = recordKeys(outlines);
  return { pick: (record) => Object.fromEntries(Object.entries(record).filter(([name]) => !unwanted.has(name))), leftOut: outlines.map((field) => field.id) };
}

/** By a field, numbers as numbers and the rest as text; records without a value come last either way. */
export function sortRecords(records: JsonObject[], field: FieldNames, descending: boolean): JsonObject[] {
  const direction = descending ? -1 : 1;
  return records.toSorted((a, b) => {
    const left = a[field.name] ?? a[field.id] ?? null;
    const right = b[field.name] ?? b[field.id] ?? null;
    if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1;
    const [leftNumber, rightNumber] = [asNumber(left), asNumber(right)];
    if (leftNumber !== undefined && rightNumber !== undefined) return direction * (leftNumber - rightNumber);
    return direction * String(left).localeCompare(String(right), "pt");
  });
}

/** Every matching record at once, which an order needs; past the read limit, says what a tool's caller can do about it. */
async function wholeRead(reading: Promise<JsonValue>): Promise<JsonValue> {
  try {
    return await reading;
  } catch (error) {
    if (!(error instanceof AnswerTooLarge)) throw error;
    throw new Error("Too many records match to order them all: narrow them with where or bbox. The highest or lowest of the whole dataset cannot be read here.", { cause: error });
  }
}

/** The first items whose JSON fits. */
function fitting<T>(items: T[], room = MAX_ROW_CHARS): T[] {
  let used = 0;
  const end = items.findIndex((item) => (used += JSON.stringify(item).length + 1) > room);
  return end === -1 ? items : items.slice(0, end);
}

interface RowPage {
  rows: JsonObject[];
  nextCursor?: string | undefined;
}

/**
 * A page whose rows fit in an answer. The cursor follows the page's last row,
 * so rows cannot be cut from its end; a page too long is read again, smaller.
 * So is one the API read itself refuses for size, which outlines can cause
 * even when they are about to be left out.
 */
async function fittingPage<T extends RowPage>(limit: number, pick: Columns["pick"], readPage: (size: number) => Promise<T>): Promise<T> {
  let size = limit;
  for (;;) {
    let page: T;
    try {
      page = await readPage(size);
    } catch (error) {
      if (!(error instanceof AnswerTooLarge) || size === 1) throw error;
      size = Math.max(1, Math.floor(size / 4));
      continue;
    }
    const rows = page.rows.map(pick);
    const kept = fitting(rows).length;
    if (kept === rows.length) return { ...page, rows };
    if (kept === 0) throw new Error("One record is too long for an answer: name the fields you need in fields.");
    size = kept;
  }
}

/** The answer as data, and the same as text for clients that read only text. */
function answer(content: NonNullable<CallToolResult["structuredContent"]>): CallToolResult {
  return { structuredContent: content, content: [{ type: "text", text: JSON.stringify(content) }] };
}
