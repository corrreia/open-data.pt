import type { Executor } from "@cloudflare/codemode";
import type { JsonObject, JsonValue } from "@open-data-pt/contract";
import { describe, expect, it } from "vitest";
import { MAX_READ_BYTES, handleMcp, type McpHost } from "#/api/mcp";
import { MAX_ANSWER_CHARS, sortRecords } from "#/api/mcp-tools";
import { jsonBody } from "#/tests/support";

const NOW = "2026-12-20T10:00:00.000Z";
const LICENCE = { id: "cc-by-4.0", name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" };

const field = (id: string, type: string) => ({ id, name: id, type, nullable: true });

function product(slug: string, title: string, role: string, fields: JsonValue[]): JsonObject {
  return {
    id: `product_${slug}`,
    slug,
    feedId: "feed_one",
    title,
    description: `${title}, as published.`,
    role,
    schema: { fields },
    version: 1,
    status: "current",
    currentAcquisitionId: null,
    watermark: null,
    rowCount: 3,
    completeness: "complete",
    stale: false,
    staleAfterSeconds: 3600,
    cadenceSeconds: 900,
    historyMode: "changes",
    exposeHistory: true,
    licence: LICENCE,
    attribution: "Fonte: DGEG",
    hasChanges: true,
    hasSeries: role === "time-series",
    updatedAt: NOW,
  };
}

const STATIONS = product("stations-2101", "Gasóleo simples station prices", "current-state", [
  field("name", "string"),
  field("municipality", "category"),
  field("price", "number"),
  field("outline", "geometry"),
]);
const PROJECTS = product("projects", "Tourism projects", "reference", [
  { ...field("NrRNET", "number"), name: "Nº do RNET" },
  { ...field("PPF", "string"), name: "Parecer" },
  { ...field("outline", "geometry"), name: "Contorno" },
]);
const POWER = product("power", "Electricity production", "time-series", []);
const WARNINGS = product("warnings", "Weather warnings", "event-log", [field("level", "category")]);
const FEED: JsonObject = {
  id: "feed_one",
  slug: "one",
  title: "Energy prices",
  description: "Prices.",
  publisher: { id: "dgeg", name: "Direção-Geral de Energia e Geologia" },
  licence: LICENCE,
  topics: ["energy"],
  format: "own-api",
  cadenceSeconds: 900,
  enabled: true,
  staleAfterSeconds: 3600,
  createdAt: NOW,
  updatedAt: NOW,
};
const ROWS: JsonObject[] = [
  { name: "A", municipality: "Lisboa", price: 1.7, outline: { type: "Point", coordinates: [0, 0] } },
  { name: "B", municipality: "Lisboa", price: 1.5, outline: null },
  { name: "C", municipality: "Lisboa", price: null, outline: null },
];

const CATALOG = new Map<string, JsonValue>([
  ["/api/products", { data: [STATIONS, POWER, WARNINGS] }],
  ["/api/feeds", { data: [FEED] }],
  ["/api/feeds/feed_one", { data: FEED }],
  ["/api/products/stations-2101", STATIONS],
  ["/api/products/projects", PROJECTS],
  ["/api/products/power", POWER],
  ["/api/products/warnings", WARNINGS],
]);

const noCode: Executor = {
  async execute() {
    throw new Error("The named tools run no code");
  },
};

/** The API as fixtures, remembering every address read past the catalog. */
function fakeHost(answer: (url: URL) => JsonValue | undefined = () => undefined) {
  const reads: URL[] = [];
  const host: McpHost = {
    executor: () => noCode,
    clientKey: async () => "203.0.113.7",
    read: async (request) => {
      const url = new URL(request.url);
      const known = CATALOG.get(url.pathname);
      if (known === undefined) reads.push(url);
      const body = known ?? answer(url);
      return body === undefined ? Response.json({ title: "Not found", status: 404, detail: "There is no such product." }, { status: 404 }) : Response.json(body);
    },
  };
  return { host, reads };
}

async function send<T>(host: McpHost, method: string, params: JsonObject): Promise<T> {
  const response = await handleMcp(
    new Request("https://open-data.pt/mcp/tools", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
    host,
  );
  expect(response.status).toBe(200);
  return (await jsonBody<{ result: T }>(response)).result;
}

interface ToolAnswer {
  content: Array<{ text: string }>;
  structuredContent?: JsonObject;
  isError?: boolean;
}
const call = (host: McpHost, name: string, args: JsonObject) => send<ToolAnswer>(host, "tools/call", { name, arguments: args });

describe("the named tools", () => {
  it("declares each tool as the assistants' directories ask: titled, read-only, with its answer described", async () => {
    const { tools } = await send<{ tools: Array<{ name: string; title?: string; outputSchema?: JsonObject; annotations?: JsonObject }> }>(fakeHost().host, "tools/list", {});
    expect(tools.map((tool) => tool.name)).toEqual(["find_datasets", "get_dataset", "read_records", "read_series", "summarize_series", "read_events"]);
    for (const tool of tools) {
      expect(tool.title, tool.name).toBeTruthy();
      expect(tool.outputSchema, tool.name).toBeDefined();
      expect(tool.annotations, tool.name).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
    }
  });

  it("finds datasets without their accents, the closest first", async () => {
    const found = await call(fakeHost().host, "find_datasets", { query: "gasoleo prices", topic: "energy" });
    expect(found.structuredContent).toMatchObject({
      datasets: [{ slug: "stations-2101", publisher: "Direção-Geral de Energia e Geologia" }, { slug: "warnings" }, { slug: "power" }],
    });
    expect((await call(fakeHost().host, "find_datasets", { query: "gasoleo", topic: "health" })).structuredContent).toEqual({ matched: 0, datasets: [] });
  });

  it("describes a dataset with its fields, publisher and download", async () => {
    const described = await call(fakeHost().host, "get_dataset", { slug: "stations-2101" });
    expect(described.structuredContent).toMatchObject({
      source: { attribution: "Fonte: DGEG", page: "https://open-data.pt/product/?slug=stations-2101" },
      publisher: { id: "dgeg" },
      parquet: "https://open-data.pt/api/products/stations-2101.parquet",
    });
  });

  it("orders every matching record by a field, with those that have no value last", async () => {
    const { host, reads } = fakeHost(() => ({ data: ROWS, numberReturned: 3 }));
    const sorted = await call(host, "read_records", { slug: "stations-2101", where: ["municipality:Lisboa"], sortBy: "price", limit: 2 });
    expect(sorted.structuredContent).toMatchObject({ matched: 3, leftOut: ["outline"] });
    expect(sorted.structuredContent?.records).toEqual([
      { name: "B", municipality: "Lisboa", price: 1.5 },
      { name: "A", municipality: "Lisboa", price: 1.7 },
    ]);
    expect(reads.map((url) => url.pathname + url.search)).toEqual(["/api/products/stations-2101/records/all?where=municipality%3ALisboa"]);
    expect(sortRecords(ROWS, { id: "price", name: "price" }, true).map((row) => row.name)).toEqual(["A", "B", "C"]);
  });

  it("reads a page again, smaller, when its rows are too long, so its cursor skips none", async () => {
    const { host, reads } = fakeHost((url) => {
      const size = Number(url.searchParams.get("limit"));
      return { data: Array.from({ length: size }, (_, index) => ({ name: `${index}`, municipality: "x".repeat(1_000) })), nextCursor: `after-${size}` };
    });
    const page = await call(host, "read_records", { slug: "stations-2101", limit: 100 });
    const records = page.structuredContent?.records;
    const kept = Array.isArray(records) ? records.length : 0;
    expect(kept).toBeGreaterThan(10);
    expect(page.structuredContent?.nextCursor).toBe(`after-${kept}`);
    expect(page.content[0]?.text.length).toBeLessThanOrEqual(MAX_ANSWER_CHARS);
    expect(reads).toHaveLength(2);
  });

  it("asks for fewer rows when outlines it will leave out make the API answer too large to read", async () => {
    const outline = "x".repeat(MAX_READ_BYTES / 20);
    const { host, reads } = fakeHost((url) => {
      const size = Number(url.searchParams.get("limit"));
      return { data: Array.from({ length: size }, () => ({ name: "A", outline })), nextCursor: `after-${size}` };
    });
    const page = await call(host, "read_records", { slug: "stations-2101", limit: 50 });
    expect(reads.map((url) => url.searchParams.get("limit"))).toEqual(["50", "12"]);
    expect(page.structuredContent).toMatchObject({ nextCursor: "after-12", leftOut: ["outline"] });
  });

  it("returns only the fields asked for, and names the real ones when one is wrong", async () => {
    const { host } = fakeHost(() => ({ data: ROWS }));
    expect((await call(host, "read_records", { slug: "stations-2101", fields: ["name"] })).structuredContent?.records).toEqual([{ name: "A" }, { name: "B" }, { name: "C" }]);
    const wrong = await call(host, "read_records", { slug: "stations-2101", fields: ["cost"] });
    expect(wrong.isError).toBe(true);
    expect(wrong.content[0]?.text).toContain("name, municipality, price, outline");
  });

  it("takes a field by its id when the records carry its name, and drops outlines by either", async () => {
    const rows: JsonObject[] = [
      { "Nº do RNET": 7, Parecer: "sim", Contorno: { type: "Point", coordinates: [0, 0] } },
      { "Nº do RNET": 3, Parecer: "não", Contorno: null },
    ];
    const { host } = fakeHost(() => ({ data: rows, numberReturned: 2 }));
    const recordsOf = async (args: JsonObject) => (await call(host, "read_records", { slug: "projects", ...args })).structuredContent?.records;
    expect(await recordsOf({ fields: ["NrRNET"] })).toEqual([{ "Nº do RNET": 7 }, { "Nº do RNET": 3 }]);
    expect(await recordsOf({ fields: ["Parecer"] })).toEqual([{ Parecer: "sim" }, { Parecer: "não" }]);
    expect(await recordsOf({ sortBy: "NrRNET" })).toEqual([
      { "Nº do RNET": 3, Parecer: "não" },
      { "Nº do RNET": 7, Parecer: "sim" },
    ]);
  });

  it("says how to narrow an order over too many records", async () => {
    const { host } = fakeHost(() => ({ data: [{ name: "x".repeat(MAX_READ_BYTES) }], numberReturned: 1 }));
    const refused = await call(host, "read_records", { slug: "stations-2101", sortBy: "price" });
    expect(refused.isError).toBe(true);
    expect(refused.content[0]?.text).toContain("narrow them with where or bbox");
  });

  it("cuts a summary to the series that fit and names the rest", async () => {
    const from = "2026-01-01T00:00:00Z";
    const to = "2026-02-01T00:00:00Z";
    const bucket = { start: NOW, count: 1, mean: 1, min: 1, max: 1 };
    const series = Array.from({ length: 40 }, (_, index) => ({ seriesKey: `s${index}`, unit: "MWh", dimensions: {}, buckets: Array.from({ length: 31 }, () => bucket) }));
    const { host } = fakeHost(() => ({ resolution: "day", timeZone: "Europe/Lisbon", from, to, coverage: { firstDay: null, through: null, until: null }, series }));
    const summary = await call(host, "summarize_series", { slug: "power", from, to });
    const shown = summary.structuredContent?.series;
    const count = Array.isArray(shown) ? shown.length : 0;
    expect(count).toBeGreaterThan(0);
    expect(summary.structuredContent?.seriesLeftOut).toBe(40 - count);
    expect(summary.structuredContent?.leftOutKeys).toContain("s39");
    expect(summary.content[0]?.text.length).toBeLessThanOrEqual(MAX_ANSWER_CHARS);
  });

  it("reads past events over a window with their coverage", async () => {
    const from = "2026-12-01T00:00:00Z";
    const to = "2026-12-20T00:00:00Z";
    const coverage = { requested: { from, to }, lakeStartsAt: null, coveredFrom: null, complete: false, reason: "Collected later." };
    const { host } = fakeHost(() => ({ data: [{ level: "yellow" }], nextCursor: null, snapshotAt: NOW, freshness: { updatedAt: NOW, stale: false }, coverage, source: "lake" }));
    expect((await call(host, "read_events", { slug: "warnings", from, to })).structuredContent).toMatchObject({ events: [{ level: "yellow" }], coverage });
  });

  it("says which tool reads a dataset, and passes the API's own words on when there is none", async () => {
    const { host } = fakeHost();
    expect((await call(host, "read_records", { slug: "power" })).content[0]?.text).toContain("read_series");
    expect((await call(host, "read_series", { slug: "warnings" })).content[0]?.text).toContain("read_records");
    const missing = await call(host, "get_dataset", { slug: "nothing" });
    expect(missing.isError).toBe(true);
    expect(missing.content[0]?.text).toContain("There is no such product.");
  });
});
