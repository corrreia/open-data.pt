# Public API

All endpoints live under `/api` on <https://open-data.pt>. No key, no account, no quota to ask for.
The generated reference is at [open-data.pt/docs](https://open-data.pt/docs) and the exact contract at
[`/openapi.json`](https://open-data.pt/openapi.json); this page is the map.

## Catalog and data

| Method | Path                                         | Purpose                                               |
| ------ | -------------------------------------------- | ----------------------------------------------------- |
| `GET`  | `/api/products`                              | Public product catalog                                |
| `GET`  | `/api/products/:slug`                        | One product's metadata                                |
| `GET`  | `/api/products/:slug/records`                | Current records with cursor pagination                |
| `GET`  | `/api/products/:slug/records/all`            | Every current record in one streamed response         |
| `GET`  | `/api/products/:slug/series`                 | Current bounded series window                         |
| `GET`  | `/api/products/:slug/series/summary`         | Series summaries by hour, Lisbon day or month         |
| `GET`  | `/api/products/:slug/series/summary/:period` | One stored summary month (`YYYY-MM`) or year (`YYYY`) |
| `GET`  | `/api/products/:slug/changes`                | Recent bounded changes                                |
| `GET`  | `/api/products/:slug/series/changes`         | Recent series corrections                             |
| `GET`  | `/api/products/:slug.geojson`                | Current geospatial records as streamed GeoJSON        |
| `GET`  | `/api/products/:slug.parquet`                | Every current record as one Parquet file              |
| `GET`  | `/api/catalog.dcat.json`                     | DCAT 3 JSON-LD catalog                                |

### Parquet

`/api/products/:slug.parquet` is a record product's current version as one Apache Parquet file, for
DuckDB, pandas, R, Spark or QGIS: `SELECT * FROM 'https://open-data.pt/api/products/dgt-crus.parquet'`.
It has an `id` column, one column per schema field, and the row's clocks (`_event_time`,
`_valid_from`, `_valid_to`, `_source_published_at`, `_source_sequence`, `_observed_at`). Numbers are
DOUBLE, dates DATE, date-times UTC TIMESTAMP, categories dictionary-encoded strings and JSON fields
JSON text; a value that is not of its field's type is left null and counted in the `dropped_values`
metadata entry. A `geometry` field is WKB with GeoParquet 1.1 metadata. The file's key-value metadata
names the product, its version, its licence and attribution, its publisher and its source.

The first request for a version writes the file into R2; later requests, and byte ranges, read it from
there, and it is deleted with the version's chunks once a newer version replaces it. A time series has
no file, and a product too large to write in one request (over a million rows) answers `413`. Why
it works this way, and why history is not offered as Parquet yet, is in
[ADR 0018](adr/0018-parquet-downloads.md).

## History

Durable history, from the lake. Every one of these requires a bounded UTC interval of at most 366
days, and answers with an opaque `nextCursor`, freshness and explicit coverage.

| Method | Path                                       | Purpose                                                                    |
| ------ | ------------------------------------------ | -------------------------------------------------------------------------- |
| `GET`  | `/api/products/:slug/events`               | Applicable event revisions in a bounded interval (`from`, `to`, `knownAt`) |
| `GET`  | `/api/products/:slug/changes/range`        | Durable changes in a bounded knowledge-time interval                       |
| `GET`  | `/api/products/:slug/series/range`         | Durable deduplicated series points; `knownAt` answers what was known then  |
| `GET`  | `/api/products/:slug/series/changes/range` | Series point revisions learned in a bounded knowledge-time interval        |

## Where the data comes from, and how it is going

| Method | Path                             | Purpose                                                                                |
| ------ | -------------------------------- | -------------------------------------------------------------------------------------- |
| `GET`  | `/api/feeds`, `/api/feeds/:id`   | Publisher, source, format, cadence and freshness of each dataset                       |
| `GET`  | `/api/acquisitions?feedId=&day=` | Collection runs, newest first, or every run of one UTC day                             |
| `GET`  | `/api/outages?days=`             | When each feed's live collection kept failing, and when the platform collected nothing |
| `GET`  | `/api/analytics?days=`           | Aggregate site, API and MCP usage; no visitor identifiers                              |
| `GET`  | `/api/health`                    | One JSON status for uptime checks                                                      |

## Rules that apply to all of it

- The API is **read-only**: every other method answers `405`.
- A product is read by its role. A `time-series` product answers `404` on `/records`, `/records/all` and
  `/changes`, and every other role on `/series`; the error's `detail` and `Link` header name the path that
  holds the data. An empty `data` with no `nextCursor` therefore means there is nothing to list, never that
  the wrong path was read.
- `/records` accepts `where=field:value` (up to five) and, for located products,
  `bbox=minLon,minLat,maxLon,maxLat`. A filtered page reads on through the product until it holds
  `limit` rows or the product ends, within a bounded amount of work per request; on a large product a
  page that reaches that bound comes back short, or with an empty `data`, and a `nextCursor`. An empty
  page with a `nextCursor` is not the end: follow the cursor until it is absent. Filtered pages count
  against the stricter rate limit, like `/records/all` and the GeoJSON export.
- `/records` also accepts `idPrefix=text`: only the records whose `id` starts with it. Records are kept in `id`
  order, so this reads one or two stored chunks whatever the size of the product, and does not count against the
  stricter limit. It is how one organisation is read from the lists keyed by tax number:
  `/api/products/igf-public-subsidies-2025/records?idPrefix=501128930-`.
- An unknown query parameter answers `400`. Requests are rate limited per client (`429` with
  `Retry-After`).
- A `/records` cursor belongs to the exact product version that issued it. If that product updates
  before the next page, the API answers `400` and says to restart without a cursor; restarting is
  the only way to avoid silently mixing two current versions.
- History cursors are opaque and have endpoint, product, window, filter and snapshot affinity. Pass
  one back only with the same request parameters. If a cursor is rejected, restart from the first
  page; do not edit or reuse it for another window.
- A product's current data is cached at the edge for a quarter of its feed's cadence, between 15
  seconds and five minutes, or an hour when the feed runs once a day or less. A page of a list longer
  than one page never stays past five minutes, as its cursor stops working when the product changes. History windows that ended more than an hour ago are cached for a day.
  Cacheable generation runs through the named `CachedApi` Worker entrypoint configured with Workers
  Caching in Wrangler 4.146.0. Local Wrangler accepts and routes the entrypoint but does not simulate
  cache hits, so production cache-hit and concurrent-miss collapsing remain an explicit verification
  gap.
- Every product states its `cadenceSeconds`, `licence` and `attribution`. The code is MIT; the data is
  not — it belongs to the institution that published it.

## For assistants

[`/mcp`](https://open-data.pt/mcp) is a keyless MCP server: a `search` tool over the OpenAPI document
and an `execute` tool against the API. [`/llms.txt`](https://open-data.pt/llms.txt) is the plain-text
guide to what exists and how to call it.
