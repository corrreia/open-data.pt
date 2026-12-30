import { MAX_HISTORY_WINDOW_DAYS, integerQueryAt, type Acquisition as ApiAcquisition, type Coverage, type Feed as ApiFeed } from "@open-data-pt/api";
import { asNumber, asObject, asString, isJsonString, parseJson, type JsonObject, type JsonValue } from "@open-data-pt/contract";

import { AnalyticsError, analyticsReport } from "#/pages/analytics";
import { CADENCE_HEADER, MAX_PAGE_CADENCE_SECONDS } from "#/api/cache";
import { REGISTRY_ROOM, type ProductDetail, type Registry } from "#/registry/registry";
import { Vocabulary } from "#/registry/vocabulary";
import {
  EXPOSED_PROBLEM_HEADERS,
  NotFoundError,
  RequestError,
  StorageUnavailableError,
  decodePathSegment,
  storageUnavailableResponse,
  validatePathEncoding,
  type HeaderMap,
} from "#/api/errors";
import type { Acquisition, Feed } from "#/registry/feed-model";
import { ObjectStore } from "#/serving/object-store";
import { parquetDownload, type ParquetStore } from "#/api/parquet-download";
import { QueryError, runLakeQuery } from "#/history/query";
import type { ParquetSource } from "#/serving/parquet";
import { PUBLISHED_AHEAD_MS, readSummaryFile, readSummaryRange, type SummaryResolution } from "#/history/summaries";
import { callRegistry, withHistorySlot } from "#/api/registry-calls";
import { ALLOWED_METHODS, MAX_FILTERS, requestIdOf } from "#/api/request-guard";
import {
  InvalidQueryError,
  Serving,
  publicProduct,
  type BoundingBox,
  type ChangeQuery,
  type FieldFilter,
  type ProductCatalog,
  type RecordQuery,
  type RowFilters,
  type SeriesQuery,
} from "#/serving/serving";

/** History windows are at most this long; longer spans take one request per window. */
const MAX_HISTORY_WINDOW_MS = MAX_HISTORY_WINDOW_DAYS * 86_400_000;

export interface ApiContext {
  env: Env;
  snapshots: ParquetStore;
  lakeQueryFetch?: typeof fetch;
  analyticsFetch?: typeof fetch;
}

type RegistryStub = DurableObjectStub<Registry>;

/**
 * The public API. It is read-only: the platform installs, schedules and
 * collects its feeds by itself, and nothing here changes it. Every endpoint is
 * open, needs no key, and answers GET, HEAD and OPTIONS only.
 */
export async function handleApi(request: Request, ctx: ApiContext): Promise<Response> {
  const url = new URL(request.url);
  const registry = (): RegistryStub => ctx.env.Registry.getByName(REGISTRY_ROOM);
  const serving = () => new Serving(publicCatalog(registry()), new ObjectStore(ctx.snapshots));

  try {
    validatePathEncoding(url.pathname);
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": ALLOWED_METHODS,
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
        },
      });
    }
    if (request.method !== "GET") return problem(405, "Method not allowed", "The API is read-only; use GET.", { Allow: ALLOWED_METHODS });

    /* ---------- Platform ---------- */
    if (url.pathname === "/api/health") return json({ status: "ok" });
    if (url.pathname === "/api" || url.pathname === "/api/") {
      const product = `${url.origin}/api/products/{slug}`;
      return json({
        name: "open-data.pt",
        description: "Free, keyless, read-only JSON over Portuguese public data. Start with the product list; every endpoint is open.",
        free: true,
        authentication: "none",
        readOnly: true,
        start: `${url.origin}/start/`,
        llms: `${url.origin}/llms.txt`,
        openapi: `${url.origin}/openapi.json`,
        mcp: `${url.origin}/mcp`,
        products: `${url.origin}/api/products`,
        catalog: `${url.origin}/api/catalog.dcat.json`,
        history: {
          events: `${product}/events?from={iso}&to={iso}[&knownAt={iso}]`,
          series: `${product}/series/range?from={iso}&to={iso}[&knownAt={iso}][&seriesKey={key}]`,
          seriesChanges: `${product}/series/changes/range?from={iso}&to={iso}[&seriesKey={key}]`,
          changes: `${product}/changes/range?from={iso}&to={iso}`,
          maximumWindowDays: MAX_HISTORY_WINDOW_DAYS,
        },
      });
    }
    if (url.pathname === "/api/outages") {
      // When each feed's live collection kept failing, and when the platform collected nothing, over the last days.
      const days = parseInteger(url, "days");
      const to = new Date().toISOString();
      const from = new Date(Date.parse(to) - days * 86_400_000).toISOString();
      const window = await registry().outages(from, to);
      return json({ from, to, trackedSince: window.trackedSince, data: window.items });
    }

    if (url.pathname === "/api/analytics") {
      // How the site, the API and the MCP server are used: counts only, from Analytics Engine; the edge keeps each window for half an hour.
      const days = parseInteger(url, "days");
      try {
        return json(await analyticsReport(ctx.env, days, Date.now(), ctx.analyticsFetch));
      } catch (error) {
        if (!(error instanceof AnalyticsError)) throw error;
        if (error.failure === "disabled") return problem(503, "Analytics unavailable", "Usage analytics are not enabled on this deployment.");
        const requestId = requestIdOf(request);
        console.error(JSON.stringify({ event: "analytics_query_failed", requestId, error: error.message }));
        return problem(502, "Analytics unavailable", `Cloudflare Analytics Engine did not answer. Try again later. Request ${requestId}.`, { "X-Request-Id": requestId });
      }
    }

    /* ---------- Feeds: what each one reads, whose it is and under what terms, and how its collection is going ---------- */
    if (url.pathname === "/api/feeds") {
      const reg = registry();
      const [feeds, catalog] = await Promise.all([reg.listFeeds(), reg.catalog()]);
      const vocabulary = new Vocabulary(catalog);
      return json({ data: feeds.map((feed) => publicFeed(feed, vocabulary, url.origin)) });
    }
    const feedMatch = url.pathname.match(/^\/api\/feeds\/([^/]+)$/);
    if (feedMatch?.[1]) {
      const reg = registry();
      const [feed, catalog] = await Promise.all([requireFeed(reg, decodePathSegment(feedMatch[1])), reg.catalog()]);
      return json({ data: publicFeed(feed, new Vocabulary(catalog), url.origin) });
    }

    /* ---------- Collection runs, across feeds or of one, recent or of one UTC day ---------- */
    if (url.pathname === "/api/acquisitions") {
      // Served from the Registry's activity mirror: one object, not one call per runner.
      const feedId = optionalQuery(url, "feedId");
      const day = optionalQuery(url, "day");
      const reg = registry();
      if (day !== undefined) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !isCalendarTime(day)) throw new RequestError("day must be a calendar date (YYYY-MM-DD)", 400);
        const limit = parseInteger(url, "limit");
        const start = `${day}T00:00:00.000Z`;
        const end = new Date(Date.parse(start) + 86_400_000).toISOString();
        const [activity, feeds] = await Promise.all([reg.activityBetween(start, end, limit, feedId), reg.listFeeds()]);
        const open = new Set(feeds.map((feed) => feed.id));
        return json({
          day,
          // Every run of the day: the mirror still reaches back to its start, and the limit cut nothing off.
          complete: activity.oldest !== null && activity.oldest <= start && !activity.more,
          data: activity.items.filter((acquisition) => open.has(acquisition.feedId)).map(publicAcquisition),
        });
      }
      const limit = parseInteger(url, "limit");
      const [acquisitions, feeds] = await Promise.all([reg.listAcquisitions(limit, feedId), reg.listFeeds()]);
      const open = new Set(feeds.map((feed) => feed.id));
      return json({ data: acquisitions.filter((acquisition) => open.has(acquisition.feedId)).map(publicAcquisition) });
    }

    /* ---------- Products ---------- */
    if (url.pathname === "/api/catalog.dcat.json") {
      const reg = registry();
      const [feeds, catalog] = await Promise.all([reg.listFeeds(), reg.catalog()]);
      return new Response(JSON.stringify(await serving().dcatCatalog(url.origin, feeds, new Vocabulary(catalog))), {
        headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=300", "Content-Type": "application/ld+json" },
      });
    }
    if (url.pathname === "/api/products") return json({ data: await serving().listProducts() });
    const geoJsonMatch = url.pathname.match(/^\/api\/products\/([^/]+)\.geojson$/);
    const parquetMatch = url.pathname.match(/^\/api\/products\/([^/]+)\.parquet$/);
    const allRecordsMatch = url.pathname.match(/^\/api\/products\/([^/]+)\/records\/all$/);
    const historyMatch = url.pathname.match(/^\/api\/products\/([^/]+)\/(events|changes\/range|series\/range|series\/changes\/range)$/);
    const summaryMatch = url.pathname.match(/^\/api\/products\/([^/]+)\/series\/summary(?:\/(\d{4}(?:-\d{2})?))?$/);
    const productMatch = url.pathname.match(/^\/api\/products\/([^/]+)(?:\/(records|changes|series|series\/changes))?$/);
    const slug = geoJsonMatch?.[1] ?? parquetMatch?.[1] ?? allRecordsMatch?.[1] ?? historyMatch?.[1] ?? summaryMatch?.[1] ?? productMatch?.[1];
    if (slug) {
      // One Registry call answers every product read: the entry, its chunk list, and whether the public may see it.
      const service = serving();
      const product = await service.product(decodePathSegment(slug));
      if (!product) throw new NotFoundError("Product was not found");
      const misread = wrongView(product, allRecordsMatch ? "records/all" : productMatch?.[2]);
      if (misread) return misread;
      if (geoJsonMatch) {
        return withCadence(
          new Response(await service.geoJson(product, rowFilters(url)), {
            headers: { "Access-Control-Allow-Origin": "*", "Content-Type": "application/geo+json" },
          }),
          product,
        );
      }
      if (parquetMatch) return await parquetDownload(request, product, ctx.snapshots, async () => parquetSource(registry(), product, url.origin));
      if (allRecordsMatch) {
        return withCadence(
          new Response(await service.allRecords(product, rowFilters(url)), {
            headers: { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json; charset=utf-8" },
          }),
          product,
        );
      }
      if (summaryMatch) {
        requireHistory(product, "time-series");
        return await seriesSummary(ctx, url, product, summaryMatch[2]);
      }
      if (historyMatch?.[2]) return await history(ctx, registry, url, product, historyMatch[2]);
      const view = productMatch?.[2];
      if (!view) return withCadence(json(publicProduct(product)), product);
      if (view === "records") {
        const cursor = optionalQuery(url, "cursor");
        const validAt = optionalTime(url, "validAt");
        const filters = rowFilters(url);
        const query: RecordQuery = { limit: parseInteger(url, "limit") };
        if (cursor) query.cursor = decodeCursor(cursor);
        if (validAt) query.validAt = validAt;
        const idPrefix = optionalQuery(url, "idPrefix");
        if (idPrefix) query.idPrefix = idPrefix;
        if (filters) query.filters = filters;
        const page = await service.records(product, query);
        const body: JsonObject = { data: page.data };
        if (page.nextCursor) body.nextCursor = encodeCursor(page.nextCursor);
        const paged = cursor !== undefined || page.nextCursor !== undefined;
        return withCadence(json(body), product, paged ? MAX_PAGE_CADENCE_SECONDS : undefined);
      }
      if (view === "changes") {
        requireHistory(product);
        const knownAt = optionalTime(url, "knownAt");
        const query: ChangeQuery = { limit: parseInteger(url, "limit") };
        if (knownAt) query.knownAt = knownAt;
        return withCadence(json({ data: await service.changes(product, query) }), product);
      }
      if (view === "series/changes") requireHistory(product, "time-series");
      const seriesKey = optionalQuery(url, "seriesKey");
      const from = optionalTime(url, "from");
      const to = optionalTime(url, "to");
      const input: SeriesQuery = { limit: parseInteger(url, "limit") };
      if (seriesKey) input.seriesKey = seriesKey;
      if (from) input.from = from;
      if (to) input.to = to;
      return withCadence(json({ data: view === "series" ? await service.series(product, input) : await service.seriesChanges(product, input) }), product);
    }

    // Assistants and scripts guess /api/{slug}: when the name is a product's, say where it is read.
    const guessed = /^\/api\/([a-z0-9][a-z0-9-]*)(?:\/|$)/.exec(url.pathname)?.[1];
    const product = guessed ? await serving().product(guessed) : undefined;
    if (product) {
      const rows = `/api/products/${product.slug}/${product.role === "time-series" ? "series" : "records"}`;
      return problem(
        404,
        "Not found",
        `${url.pathname} is not an endpoint. ${product.slug} is a ${product.role} product: read it with GET ${rows}, and describe it with GET /api/products/${product.slug}. Lists answer as an object: { data: [...], nextCursor }.`,
        { Link: `<${rows}>; rel="alternate"` },
      );
    }
    return problem(
      404,
      "Not found",
      "The requested endpoint does not exist. Products are read under /api/products/{slug}; GET /api/products lists them, and /openapi.json describes every endpoint.",
    );
  } catch (error) {
    if (error instanceof NotFoundError) return problem(404, "Not found", error.message);
    if (error instanceof StorageUnavailableError) return storageUnavailableResponse(error);
    if (error instanceof RequestError) {
      const title = error.status === 429 ? "Too many requests" : error.status === 413 ? "Too large for one file" : "Invalid request";
      return problem(error.status, title, error.message, error.headers);
    }
    if (error instanceof InvalidQueryError) return problem(400, "Invalid request", error.message);
    if (error instanceof QueryError && error.failure === "disabled") return problem(503, "History unavailable", "History queries are not enabled on this deployment.");
    const message = error instanceof Error ? error.message : String(error);
    // Durable Object RPC keeps an error's message but not its class.
    if (/(^|\s)(was not found|not found)$/i.test(message)) return problem(404, "Not found", "The requested resource was not found.");
    const requestId = requestIdOf(request);
    console.error(JSON.stringify({ event: "api_request_failed", requestId, method: request.method, path: url.pathname, error: message }));
    if (error instanceof QueryError) {
      const failed = historyFailure(error.failure);
      return problem(failed.status, failed.title, `${failed.detail} Request ${requestId}.`, { "X-Request-Id": requestId });
    }
    return problem(500, "Request failed", `Something went wrong on our side. Request ${requestId}.`, { "X-Request-Id": requestId });
  }
}

/* ---------- Series summaries ---------- */

const RESOLUTIONS = new Set(["hour", "day", "month"]);
const isResolution = (value: string): value is SummaryResolution => RESOLUTIONS.has(value);

/** A time series' summaries: one Lisbon month's or year's file as stored, or any window by hour, Lisbon day or Lisbon month. Both read R2 alone, never the lake. */
async function seriesSummary(ctx: ApiContext, url: URL, product: ProductDetail, period: string | undefined): Promise<Response> {
  const objects = new ObjectStore(ctx.snapshots);
  if (period) {
    const stored = await readSummaryFile(objects, product.slug, period);
    if (!stored) throw new NotFoundError(`No summary exists for ${period.length === 4 ? "that year" : "that month"}`);
    return json(stored);
  }
  const resolution = optionalQuery(url, "resolution");
  if (resolution !== undefined && !isResolution(resolution)) throw new RequestError("resolution must be hour, day or month", 400);
  return json(
    await readSummaryRange(objects, product.slug, { from: requiredDate(url, "from"), to: requiredDate(url, "to"), resolution, seriesKeys: url.searchParams.getAll("seriesKey") }),
  );
}

/* ---------- History ---------- */

/** The four typed history endpoints, all bounded to the route contract's maximum window. */
async function history(ctx: ApiContext, registry: () => RegistryStub, url: URL, product: ProductDetail, endpoint: string): Promise<Response> {
  if (endpoint === "events") return eventRange(ctx, registry, url, product, await historicalFeed(registry, product, "event-log"));
  if (endpoint === "series/range") return seriesRange(ctx, registry, url, product, await historicalFeed(registry, product, "time-series"));
  if (endpoint === "series/changes/range") return seriesChangeRange(ctx, registry, url, product, await historicalFeed(registry, product, "time-series"));
  const feed = await historicalFeed(registry, product);
  // A series product's revisions are points; its records table is empty.
  if (product.role === "time-series") return seriesChangeRange(ctx, registry, url, product, feed);
  return recordChangeRange(ctx, registry, url, product, feed);
}

/** The applicable revision of each event in [from, to), as known now or at `knownAt`. */
async function eventRange(ctx: ApiContext, registry: () => RegistryStub, url: URL, product: HistoricalProduct, feed: Feed): Promise<Response> {
  const { from, to } = historyWindow(url);
  const requestedKnownAt = optionalTime(url, "knownAt");
  const cursor = historyCursor(url, { endpoint: "events", slug: product.slug, from, to, seriesKey: undefined, knownAt: requestedKnownAt });
  const snapshotAt = cursor?.snapshotAt ?? new Date().toISOString();
  const knownAt = requestedKnownAt ?? snapshotAt;
  const limit = parseInteger(url, "limit");
  const cursorClause = cursor
    ? ` AND (event_time < TIMESTAMP '${cursor.time}' OR (event_time = TIMESTAMP '${cursor.time}' AND entity_key > '${sqlString(cursor.key)}') OR (event_time = TIMESTAMP '${cursor.time}' AND entity_key = '${sqlString(cursor.key)}' AND revision_id < '${sqlString(cursor.revision)}'))`
    : "";
  const sql = `WITH ranked AS (SELECT revision_id, entity_key, operation, event_time, valid_from, valid_to, source_published_at, observed_at, ingested_at, payload, ROW_NUMBER() OVER (PARTITION BY entity_key ORDER BY observed_at DESC, revision_id DESC) AS rn FROM open_data.records WHERE feed_id = '${sqlString(product.feedId)}' AND product_slug = '${sqlString(product.slug)}'${ingestFloor(feed, from)} AND __ingest_ts <= TIMESTAMP '${snapshotAt}' AND observed_at <= TIMESTAMP '${knownAt}') SELECT revision_id, entity_key, operation, event_time, valid_from, valid_to, source_published_at, observed_at, ingested_at, payload FROM ranked WHERE rn = 1 AND operation != 'retract' AND event_time >= TIMESTAMP '${from}' AND event_time < TIMESTAMP '${to}'${cursorClause} ORDER BY event_time DESC, entity_key ASC, revision_id DESC LIMIT ${limit + 1}`;
  const result = await runTypedHistoryQuery(registry, ctx, sql, `events:${product.slug}`);
  const page = result.rows.slice(0, limit).map((row) => {
    const payload = requiredHistoryObject(row.payload, "event payload");
    return {
      ...lakePayload(payload),
      id: requiredHistoryString(row.entity_key, "event entity key"),
      operation: requiredHistoryString(row.operation, "event operation"),
      eventTime: requiredHistoryTime(row.event_time, "event time"),
      sourcePublishedAt: optionalHistoryTime(row.source_published_at, "event source publication time"),
      sourceSequence: lakeSourceSequence(payload),
      observedAt: requiredHistoryTime(row.observed_at, "event observation time"),
      ingestedAt: requiredHistoryTime(row.ingested_at, "event ingestion time"),
    };
  });
  const last = result.rows[limit - 1];
  return json({
    data: page,
    nextCursor:
      result.rows.length > limit && last
        ? encodeHistoryCursor({ endpoint: "events", slug: product.slug, from, to, seriesKey: undefined, knownAt: requestedKnownAt, snapshotAt }, last)
        : null,
    snapshotAt,
    knownAt,
    freshness: { updatedAt: product.updatedAt, stale: product.stale },
    coverage: coverageFor(feed, product.slug, from, to),
    source: "lake",
  });
}

/** Every record revision ingested in [from, to), newest knowledge first. */
async function recordChangeRange(ctx: ApiContext, registry: () => RegistryStub, url: URL, product: HistoricalProduct, feed: Feed): Promise<Response> {
  const { from, to } = historyWindow(url);
  const cursor = historyCursor(url, { endpoint: "record-changes", slug: product.slug, from, to, seriesKey: undefined, knownAt: undefined });
  const snapshotAt = cursor?.snapshotAt ?? new Date().toISOString();
  const limit = parseInteger(url, "limit");
  const cursorClause = cursor
    ? ` AND (observed_at < TIMESTAMP '${cursor.time}' OR (observed_at = TIMESTAMP '${cursor.time}' AND entity_key > '${sqlString(cursor.key)}') OR (observed_at = TIMESTAMP '${cursor.time}' AND entity_key = '${sqlString(cursor.key)}' AND revision_id < '${sqlString(cursor.revision)}'))`
    : "";
  // Knowledge time never precedes ingestion, so the ingest-day partitions before `from` can be skipped.
  const sql = `WITH unique_revisions AS (SELECT revision_id, entity_key, operation, event_time, valid_from, valid_to, source_published_at, observed_at, ingested_at, payload, ROW_NUMBER() OVER (PARTITION BY revision_id ORDER BY ingested_at DESC) AS duplicate_rank FROM open_data.records WHERE feed_id = '${sqlString(product.feedId)}' AND product_slug = '${sqlString(product.slug)}' AND __ingest_ts >= TIMESTAMP '${from}' AND __ingest_ts <= TIMESTAMP '${snapshotAt}') SELECT revision_id, entity_key, operation, event_time, valid_from, valid_to, source_published_at, observed_at, ingested_at, payload FROM unique_revisions WHERE duplicate_rank = 1 AND observed_at >= TIMESTAMP '${from}' AND observed_at < TIMESTAMP '${to}'${cursorClause} ORDER BY observed_at DESC, entity_key ASC, revision_id DESC LIMIT ${limit + 1}`;
  const result = await runTypedHistoryQuery(registry, ctx, sql, `changes:${product.slug}`);
  const page = result.rows.slice(0, limit).map((row) => {
    const payload = requiredHistoryObject(row.payload, "record revision payload");
    return {
      revisionId: requiredHistoryString(row.revision_id, "record revision id"),
      entityKey: requiredHistoryString(row.entity_key, "record entity key"),
      operation: requiredHistoryString(row.operation, "record operation"),
      eventTime: optionalHistoryTime(row.event_time, "record event time"),
      validFrom: optionalHistoryTime(row.valid_from, "record valid-from time"),
      validTo: optionalHistoryTime(row.valid_to, "record valid-to time"),
      sourcePublishedAt: optionalHistoryTime(row.source_published_at, "record source publication time"),
      sourceSequence: lakeSourceSequence(payload),
      observedAt: requiredHistoryTime(row.observed_at, "record observation time"),
      ingestedAt: requiredHistoryTime(row.ingested_at, "record ingestion time"),
      payload: lakePayload(payload),
    };
  });
  const last = result.rows[limit - 1];
  return json({
    data: page,
    nextCursor:
      result.rows.length > limit && last
        ? encodeHistoryCursor({ endpoint: "record-changes", slug: product.slug, from, to, seriesKey: undefined, knownAt: undefined, snapshotAt }, last)
        : null,
    snapshotAt,
    freshness: { updatedAt: product.updatedAt, stale: product.stale },
    coverage: coverageFor(feed, product.slug, from, to),
    source: "lake",
  });
}

/**
 * The value of each point with an event time in [from, to): the latest
 * revision now, or the latest one known at `knownAt`, so a window can be read
 * exactly as it was published at any past moment.
 */
async function seriesRange(ctx: ApiContext, registry: () => RegistryStub, url: URL, product: HistoricalProduct, feed: Feed): Promise<Response> {
  const { from, to } = historyWindow(url);
  const requestedKnownAt = optionalTime(url, "knownAt");
  const seriesKey = optionalQuery(url, "seriesKey");
  const cursor = historyCursor(url, { endpoint: "series", slug: product.slug, from, to, seriesKey, knownAt: requestedKnownAt });
  const snapshotAt = cursor?.snapshotAt ?? new Date().toISOString();
  const knownAt = requestedKnownAt ?? snapshotAt;
  const limit = parseInteger(url, "limit");
  const seriesClause = seriesKey ? ` AND series_key = '${sqlString(seriesKey)}'` : "";
  const knownClause = ` AND observed_at <= TIMESTAMP '${knownAt}'`;
  const cursorClause = cursor
    ? ` AND (event_time < TIMESTAMP '${cursor.time}' OR (event_time = TIMESTAMP '${cursor.time}' AND series_key > '${sqlString(cursor.key)}') OR (event_time = TIMESTAMP '${cursor.time}' AND series_key = '${sqlString(cursor.key)}' AND revision_id < '${sqlString(cursor.revision)}'))`
    : "";
  const sql = `WITH ranked AS (SELECT revision_id, series_key, event_time, value, unit, dimensions, observed_at, ROW_NUMBER() OVER (PARTITION BY series_key, event_time ORDER BY observed_at DESC, revision_id DESC) AS rn FROM open_data.points WHERE feed_id = '${sqlString(product.feedId)}' AND product_slug = '${sqlString(product.slug)}'${ingestFloor(feed, from)} AND __ingest_ts <= TIMESTAMP '${snapshotAt}'${seriesClause}${knownClause}) SELECT revision_id, series_key, event_time, value, unit, dimensions, observed_at FROM ranked WHERE rn = 1 AND event_time >= TIMESTAMP '${from}' AND event_time < TIMESTAMP '${to}'${cursorClause} ORDER BY event_time DESC, series_key ASC, revision_id DESC LIMIT ${limit + 1}`;
  const result = await runTypedHistoryQuery(registry, ctx, sql, `series:${product.slug}`);
  const page = result.rows.slice(0, limit).map((row) => ({
    seriesKey: requiredHistoryString(row.series_key, "series key"),
    eventTime: requiredHistoryTime(row.event_time, "series event time"),
    value: requiredHistoryNumber(row.value, "series value"),
    unit: requiredHistoryString(row.unit, "series unit"),
    dimensions: requiredHistoryObject(row.dimensions, "series dimensions"),
    observedAt: requiredHistoryTime(row.observed_at, "series observation time"),
  }));
  const last = result.rows[limit - 1];
  return json({
    data: page,
    nextCursor:
      result.rows.length > limit && last ? encodeHistoryCursor({ endpoint: "series", slug: product.slug, from, to, seriesKey, knownAt: requestedKnownAt, snapshotAt }, last) : null,
    snapshotAt,
    knownAt,
    freshness: { updatedAt: product.updatedAt, stale: product.stale },
    coverage: coverageFor(feed, product.slug, from, to),
    source: "lake",
  });
}

/** Every point revision learned in [from, to), newest public knowledge first. */
async function seriesChangeRange(ctx: ApiContext, registry: () => RegistryStub, url: URL, product: HistoricalProduct, feed: Feed): Promise<Response> {
  const { from, to } = historyWindow(url);
  const seriesKey = optionalQuery(url, "seriesKey");
  const cursor = historyCursor(url, { endpoint: "series-changes", slug: product.slug, from, to, seriesKey, knownAt: undefined });
  const snapshotAt = cursor?.snapshotAt ?? new Date().toISOString();
  const limit = parseInteger(url, "limit");
  const seriesClause = seriesKey ? ` AND series_key = '${sqlString(seriesKey)}'` : "";
  const cursorClause = cursor
    ? ` AND (observed_at < TIMESTAMP '${cursor.time}' OR (observed_at = TIMESTAMP '${cursor.time}' AND series_key > '${sqlString(cursor.key)}') OR (observed_at = TIMESTAMP '${cursor.time}' AND series_key = '${sqlString(cursor.key)}' AND revision_id < '${sqlString(cursor.revision)}'))`
    : "";
  // Knowledge time never precedes ingestion, so partitions before `from` hold none of the window.
  const sql = `WITH unique_revisions AS (SELECT revision_id, series_key, event_time, value, unit, dimensions, observed_at, __ingest_ts AS ingested_at, ROW_NUMBER() OVER (PARTITION BY revision_id ORDER BY __ingest_ts DESC) AS duplicate_rank FROM open_data.points WHERE feed_id = '${sqlString(product.feedId)}' AND product_slug = '${sqlString(product.slug)}' AND __ingest_ts >= TIMESTAMP '${from}' AND __ingest_ts <= TIMESTAMP '${snapshotAt}'${seriesClause}) SELECT revision_id, series_key, event_time, value, unit, dimensions, observed_at, ingested_at FROM unique_revisions WHERE duplicate_rank = 1 AND observed_at >= TIMESTAMP '${from}' AND observed_at < TIMESTAMP '${to}'${cursorClause} ORDER BY observed_at DESC, series_key ASC, revision_id DESC LIMIT ${limit + 1}`;
  const result = await runTypedHistoryQuery(registry, ctx, sql, `series-changes:${product.slug}`);
  const page = result.rows.slice(0, limit).map((row) => ({
    revisionId: requiredHistoryString(row.revision_id, "series revision id"),
    seriesKey: requiredHistoryString(row.series_key, "series key"),
    eventTime: requiredHistoryTime(row.event_time, "series event time"),
    value: requiredHistoryNumber(row.value, "series value"),
    unit: requiredHistoryString(row.unit, "series unit"),
    dimensions: requiredHistoryObject(row.dimensions, "series dimensions"),
    observedAt: requiredHistoryTime(row.observed_at, "series observation time"),
    ingestedAt: requiredHistoryTime(row.ingested_at, "series ingestion time"),
  }));
  const last = result.rows[limit - 1];
  return json({
    data: page,
    nextCursor:
      result.rows.length > limit && last
        ? encodeHistoryCursor({ endpoint: "series-changes", slug: product.slug, from, to, seriesKey, knownAt: undefined, snapshotAt }, last)
        : null,
    snapshotAt,
    freshness: { updatedAt: product.updatedAt, stale: product.stale },
    coverage: coverageFor(feed, product.slug, from, to),
    source: "lake",
  });
}

/** The product a history endpoint serves, as the public catalog shows it. */
interface HistoricalProduct {
  slug: string;
  feedId: string;
  role: string;
  updatedAt: string;
  stale: boolean;
}

/** Both ends of a history window, as ISO 8601 UTC times. */
interface HistoryWindow {
  from: string;
  to: string;
}

/** A validated history window: both ends given, ordered and within the route contract's maximum. */
function historyWindow(url: URL): HistoryWindow {
  const from = requiredDate(url, "from");
  const to = requiredDate(url, "to");
  if (from >= to) throw new RequestError("from must be before to", 400);
  if (Date.parse(to) - Date.parse(from) > MAX_HISTORY_WINDOW_MS)
    throw new RequestError(`A history window cannot exceed ${MAX_HISTORY_WINDOW_DAYS} days; page through longer spans one window at a time`, 400);
  return { from, to };
}

/**
 * For feeds whose facts are observed after they happen (events, observations),
 * a revision about an event in [from, to) cannot have been ingested long before
 * `from`: only as far ahead as a source publishes, since day-ahead prices and
 * forecasts arrive before the hours they are about. No revision at all was
 * ingested before the lake began. Either bound lets the day-partitioned lake
 * skip older files.
 */
function ingestFloor(feed: Feed, from: string): string {
  return feed.eventTimed ? ` AND __ingest_ts >= TIMESTAMP '${new Date(Date.parse(from) - PUBLISHED_AHEAD_MS).toISOString()}'` : "";
}

/**
 * When history begins: the first ingest day the lake's tables hold, 2026-09-09
 * for both, which coverage reports. It was asked of the lake on every fresh
 * isolate (`MIN(__ingest_ts)`, a whole Basin SQL query before the one asked for),
 * to clamp windows to it; but the lake has no files before it, so the clamp
 * pruned nothing, and it is a date that does not move.
 */
const LAKE_STARTS_AT = "2026-09-09T00:00:00.000Z";

async function runTypedHistoryQuery(registry: () => RegistryStub, ctx: ApiContext, sql: string, label: string) {
  return await withHistorySlot(registry, () => runLakeQuery(ctx.env, sql, label, ctx.lakeQueryFetch));
}

/** A history view of a product whose policy does not serve history, or of the wrong role, does not exist. */
function requireHistory(product: ProductDetail, role?: "event-log" | "time-series"): void {
  if (!product.exposeHistory || (role !== undefined && product.role !== role)) throw new NotFoundError("Historical product was not found");
}

/**
 * A view that a product of this role never fills: a time series has points and no records, and every
 * other role the reverse. An empty 200 would read as "no data", so say where the data is instead.
 */
function wrongView(product: ProductDetail, view: string | undefined): Response | undefined {
  const series = product.role === "time-series";
  let right: string | undefined;
  if (series && (view === "records" || view === "records/all")) right = "series";
  // Only a product that serves history has corrections to point at; the others answer as any missing history does.
  else if (series && view === "changes" && product.exposeHistory) right = "series/changes";
  else if (!series && view === "series") right = "records";
  if (!right) return undefined;
  const path = `/api/products/${product.slug}/${right}`;
  const what = series ? "a time series" : `a ${product.role} product, not a time series`;
  return problem(404, "Not found", `${product.slug} is ${what}. Read ${path}.`, { Link: `<${path}>; rel="alternate"` });
}

/** The feed behind a product's history: its semantics bound the lake scan, its backfill states coverage. */
async function historicalFeed(registry: () => RegistryStub, product: ProductDetail, role?: "event-log" | "time-series"): Promise<Feed> {
  requireHistory(product, role);
  const feed = await callRegistry(registry, (coordinator) => coordinator.getFeed(product.feedId));
  if (!feed) throw new NotFoundError("Historical product was not found");
  return feed;
}

/** Tell the edge how often this product changes, so it can keep one that changes rarely for longer. */
function withCadence(response: Response, product: ProductDetail, longest = Infinity): Response {
  response.headers.set(CADENCE_HEADER, String(Math.min(product.cadenceSeconds, longest)));
  return response;
}

const DELIVERY_VERIFIED_SINCE = "2026-11-10T00:00:00.000Z";

function coverageFor(feed: Feed, productSlug: string, from: string, to: string): Coverage {
  const backfill = feed.backfill;
  const coveredFrom = backfill?.floors[productSlug];
  const deliveryPending = (feed.historyBacklog ?? 0) > 0;
  const deliveryVerified = from >= DELIVERY_VERIFIED_SINCE;
  const complete = backfill?.status === "complete" && Boolean(coveredFrom && coveredFrom <= from) && !deliveryPending && deliveryVerified;
  let reason: string | null = null;
  if (!backfill) reason = "No completed historical walk is recorded";
  else if (backfill.status !== "complete") reason = `Historical walk is ${backfill.status}`;
  else if (!coveredFrom || coveredFrom > from) reason = "The source walk has not reached the requested product window";
  else if (deliveryPending) reason = "Committed history is still waiting for delivery";
  else if (!deliveryVerified) reason = `Delivery completeness is verified only from ${DELIVERY_VERIFIED_SINCE}`;
  return { requested: { from, to }, lakeStartsAt: LAKE_STARTS_AT, coveredFrom: coveredFrom ?? null, complete, reason };
}

/* ---------- Visibility ---------- */

async function requireFeed(reg: RegistryStub, feedId: string): Promise<Feed> {
  const feed = await reg.getFeed(feedId);
  if (!feed) throw new NotFoundError("Feed was not found");
  return feed;
}

/** Where a Parquet file's data comes from, for its metadata: the product's API URL, its publisher and the source page the feed last read. */
async function parquetSource(reg: RegistryStub, product: ProductDetail, origin: string): Promise<ParquetSource> {
  const [feed, catalog] = await Promise.all([reg.getFeed(product.feedId), reg.catalog()]);
  const source: ParquetSource = { apiUrl: `${origin}/api/products/${encodeURIComponent(product.slug)}` };
  if (feed) source.publisher = new Vocabulary(catalog).publisherRef(feed.publisher, origin);
  if (feed?.sourceUrl) source.sourceUrl = feed.sourceUrl;
  return source;
}

/** The Registry's product index, as the public API reads it. */
function publicCatalog(reg: RegistryStub): ProductCatalog {
  return { listProducts: async () => reg.listProducts(), getProduct: async (slug) => reg.getProduct(slug) };
}

/**
 * A feed as the API shows it: where the data comes from, how often it is read, and how its
 * collection is going. The runner's scope and checkpoint, the policy, the library, the lake
 * backlog and raw errors stay inside the platform; /api/outages says when a source failed.
 */
function publicFeed(feed: Feed, vocabulary: Vocabulary, origin: string): ApiFeed {
  const {
    feedEpoch: _epoch,
    resourceKey: _resource,
    configHash: _config,
    eventTimed: _eventTimed,
    history: _history,
    checkpoint: _checkpoint,
    policy,
    library: _library,
    publisher,
    licence,
    topics,
    attribution,
    cooldownUntil: _cooldown,
    lastError: _error,
    historyBacklog: _backlog,
    backfill: _backfill,
    ...publicValue
  } = feed;
  const terms = vocabulary.feedTerms(attribution === undefined ? { publisher, licence, topics } : { publisher, licence, topics, attribution }, origin);
  return { ...publicValue, ...terms, cadenceSeconds: policy.cadenceSeconds };
}

/* ---------- Record filters ---------- */

/** `where=field:value` (repeatable) and `bbox=west,south,east,north`, if given. */
function rowFilters(url: URL): RowFilters | undefined {
  const where = url.searchParams.getAll("where").map(parseWhere);
  const bbox = optionalQuery(url, "bbox");
  if (where.length === 0 && !bbox) return undefined;
  if (where.length > MAX_FILTERS) throw new RequestError(`At most ${MAX_FILTERS} where filters are allowed`, 400);
  const filters: RowFilters = {};
  if (where.length > 0) filters.where = where;
  if (bbox) filters.bbox = parseBbox(bbox);
  return filters;
}

function parseWhere(value: string): FieldFilter {
  const separator = value.indexOf(":");
  const field = separator > 0 ? value.slice(0, separator).trim() : "";
  const expected = separator > 0 ? value.slice(separator + 1) : "";
  if (!field || field.length > 128 || expected.length > 200) throw new RequestError("where must be field:value", 400);
  return { field, value: expected };
}

function parseBbox(value: string): BoundingBox {
  const parts = value.split(",").map((part) => Number(part.trim()));
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) throw new RequestError("bbox must be minLon,minLat,maxLon,maxLat in degrees", 400);
  const [west = 0, south = 0, east = 0, north = 0] = parts;
  if (west < -180 || east > 180 || south < -90 || north > 90 || west >= east || south >= north) {
    throw new RequestError("bbox must be minLon,minLat,maxLon,maxLat in degrees, with min below max", 400);
  }
  return { west, south, east, north };
}

/* ---------- Views ---------- */

/** A run as the API shows it; the lake bookkeeping and the failure code stay inside the platform. */
function publicAcquisition(acquisition: Acquisition): ApiAcquisition {
  const { historyRows: _history, errorCode: _code, ...publicValue } = acquisition;
  return publicValue;
}

/* ---------- Parameters ---------- */

/** Whether a time reads as a date the calendar has: Date.parse rolls 30 February over into March. */
function isCalendarTime(value: string): boolean {
  if (Number.isNaN(Date.parse(value))) return false;
  const date = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!date) return true;
  const [year, month, day] = [Number(date[1]), Number(date[2]), Number(date[3])];
  const check = new Date(Date.UTC(year, month - 1, day));
  return check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
}

function requiredDate(url: URL, name: string): string {
  const value = optionalQuery(url, name);
  if (!value || !isCalendarTime(value)) throw new RequestError(`${name} must be an ISO 8601 date-time`, 400);
  return new Date(value).toISOString();
}

/** An optional ISO 8601 time parameter, normalized. */
function optionalTime(url: URL, name: string): string | undefined {
  const value = optionalQuery(url, name);
  if (value === undefined) return undefined;
  if (!isCalendarTime(value)) throw new RequestError(`${name} must be an ISO 8601 date-time`, 400);
  return new Date(value).toISOString();
}

type HistoryEndpoint = "events" | "record-changes" | "series" | "series-changes";

interface HistoryCursorContext {
  endpoint: HistoryEndpoint;
  slug: string;
  from: string;
  to: string;
  seriesKey: string | undefined;
  knownAt: string | undefined;
}

interface HistoryCursorValue extends HistoryCursorContext {
  version: 2;
  snapshotAt: string;
  time: string;
  key: string;
  revision: string;
}

function encodeHistoryCursor(context: HistoryCursorContext & { snapshotAt: string }, row: JsonObject): string {
  const eventOrdered = context.endpoint === "events" || context.endpoint === "series";
  const recordOrdered = context.endpoint === "events" || context.endpoint === "record-changes";
  const time = requiredHistoryString(row[eventOrdered ? "event_time" : "observed_at"], "cursor time");
  const key = requiredHistoryString(row[recordOrdered ? "entity_key" : "series_key"], "cursor key");
  const revision = requiredHistoryString(row.revision_id, "cursor revision");
  return encodeCursor(
    JSON.stringify({ version: 2, ...context, seriesKey: context.seriesKey ?? null, knownAt: context.knownAt ?? null, time: new Date(time).toISOString(), key, revision }),
  );
}

function historyCursor(url: URL, expected: HistoryCursorContext): HistoryCursorValue | undefined {
  const encoded = optionalQuery(url, "cursor");
  if (!encoded) return undefined;
  try {
    const value = asObject(parseJson(decodeCursor(encoded)));
    const version = value?.version;
    const endpoint = asString(value?.endpoint);
    const slug = asString(value?.slug);
    const from = asString(value?.from);
    const to = asString(value?.to);
    const seriesKey = asString(value?.seriesKey);
    const knownAt = asString(value?.knownAt);
    const snapshotAt = asString(value?.snapshotAt);
    const time = asString(value?.time);
    const key = asString(value?.key);
    const revision = asString(value?.revision);
    if (
      version !== 2 ||
      endpoint !== expected.endpoint ||
      slug !== expected.slug ||
      from !== expected.from ||
      to !== expected.to ||
      seriesKey !== expected.seriesKey ||
      knownAt !== expected.knownAt ||
      !snapshotAt ||
      Number.isNaN(Date.parse(snapshotAt)) ||
      !time ||
      Number.isNaN(Date.parse(time)) ||
      key === undefined ||
      revision === undefined
    )
      throw new Error("cursor does not match this query");
    return {
      version: 2,
      endpoint: expected.endpoint,
      slug,
      from,
      to,
      seriesKey,
      knownAt,
      snapshotAt: new Date(snapshotAt).toISOString(),
      time: new Date(time).toISOString(),
      key,
      revision,
    };
  } catch {
    throw new RequestError("cursor is invalid or belongs to another history query", 400);
  }
}

function requiredHistoryString(value: JsonValue | undefined, field: string): string {
  const text = asString(value);
  if (text === undefined) throw new QueryError(`Basin SQL returned an invalid ${field}`, "unreadable");
  return text;
}

function requiredHistoryTime(value: JsonValue | undefined, field: string): string {
  const text = requiredHistoryString(value, field);
  const time = Date.parse(text);
  if (Number.isNaN(time)) throw new QueryError(`Basin SQL returned an invalid ${field}`, "unreadable");
  return new Date(time).toISOString();
}

function optionalHistoryTime(value: JsonValue | undefined, field: string): string | null {
  return value === undefined || value === null ? null : requiredHistoryTime(value, field);
}

function requiredHistoryNumber(value: JsonValue | undefined, field: string): number {
  const number = asNumber(value);
  if (number === undefined || !Number.isFinite(number)) throw new QueryError(`Basin SQL returned an invalid ${field}`, "unreadable");
  return number;
}

function requiredHistoryObject(value: JsonValue | undefined, field: string): JsonObject {
  const object = lakeObject(value);
  if (!object) throw new QueryError(`Basin SQL returned an invalid ${field}`, "unreadable");
  return object;
}

/** A lake JSON field, whether Basin SQL returned JSON text or an object. */
function lakeObject(value: JsonValue | undefined): JsonObject | null {
  if (isJsonString(value)) {
    try {
      return asObject(parseJson(value)) ?? null;
    } catch {
      return null;
    }
  }
  return asObject(value) ?? null;
}

const SOURCE_SEQUENCE_FIELD = "__openDataSourceSequence";

/** One row's payload, stripping the kernel-owned history metadata envelope. */
function lakePayload(payload: JsonValue | undefined): JsonObject {
  const value = lakeObject(payload) ?? {};
  const { [SOURCE_SEQUENCE_FIELD]: _sequence, ...source } = value;
  return source;
}

function lakeSourceSequence(payload: JsonValue | undefined): string | null {
  return asString(lakeObject(payload)?.[SOURCE_SEQUENCE_FIELD]) ?? null;
}

function encodeCursor(value: string): string {
  return btoa(unescape(encodeURIComponent(value)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function decodeCursor(value: string): string {
  try {
    const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
    const padding = "=".repeat((4 - (normalized.length % 4)) % 4);
    return decodeURIComponent(escape(atob(normalized + padding)));
  } catch {
    throw new RequestError("cursor is invalid", 400);
  }
}

function optionalQuery(url: URL, name: string): string | undefined {
  const value = url.searchParams.get(name)?.trim();
  return value ? value : undefined;
}

function parseInteger(url: URL, name: string): number {
  const bounds = integerQueryAt(url.pathname, name);
  if (!bounds) throw new Error(`Route metadata has no integer query parameter ${name} for ${url.pathname}`);
  const raw = url.searchParams.get(name);
  if (raw === null) return bounds.default;
  if (!/^\d+$/.test(raw)) throw new RequestError(`${name} must be an integer`, 400);
  const value = Number(raw);
  if (value < bounds.minimum || value > bounds.maximum) throw new RequestError(`${name} must be between ${bounds.minimum} and ${bounds.maximum}`, 400);
  if (bounds.values && !bounds.values.includes(value)) throw new RequestError(`${name} must be one of ${bounds.values.join(", ")}`, 400);
  return value;
}

/* ---------- Responses ---------- */

function json<T>(value: T, status = 200): Response {
  return Response.json(value, { status, headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" } });
}

/** An `application/problem+json` answer. Details never carry internal error text. */
export function problem(status: number, title: string, detail: string, headers: HeaderMap = {}): Response {
  return Response.json(
    { type: "about:blank", title, status, detail },
    {
      status,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Expose-Headers": EXPOSED_PROBLEM_HEADERS,
        "Cache-Control": "no-store",
        "Content-Type": "application/problem+json",
        ...headers,
      },
    },
  );
}

/** A failed history query told as the caller can act on it; the store's own message stays in the log. */
function historyFailure(failure: QueryError["failure"]) {
  if (failure === "timeout") return { status: 504, title: "History query timed out", detail: "The history store took too long to answer. Ask for a shorter window." };
  if (failure === "refused")
    return {
      status: 500,
      title: "History query failed",
      detail: "open-data.pt built a history query that its own safety check refused. That is a bug on our side, not in your request.",
    };
  if (failure === "unreadable") return { status: 502, title: "History query failed", detail: "The history store answered with something open-data.pt could not read." };
  return { status: 502, title: "History query failed", detail: "The history store could not run this query. Try again, or ask for a shorter window." };
}

/** Quote a value for a single-quoted SQL literal: only what the lake query surface allows. */
function sqlString(value: string): string {
  if (value.length > 200 || hasControlCharacter(value)) throw new RequestError("Invalid value", 400);
  return value.replaceAll("'", "''");
}

/** Control characters have no place in a lake query literal. */
function hasControlCharacter(value: string): boolean {
  for (const character of value) {
    if ((character.codePointAt(0) ?? 0) < 0x20) return true;
  }
  return false;
}
