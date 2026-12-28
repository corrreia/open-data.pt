import { describe, expect, it } from "vitest";
import { feedCollection } from "#/tests/catalog";
import { jsonAs, readFixtureBytes } from "#/tests/support";
import { GatekeeperError, MAX_RECORD_BYTES, NORMALIZED_PROTOCOL, collectNormalized, type CollectionRequest, type JsonObject } from "#/index";
import { decodeColumn, listsOf, parseFooter, text } from "../columns";
import { validateOvertureFeedConfig } from "../overture";

/**
 * Three small files with the columns, the nesting, the encodings and the compression of Overture's, built with pyarrow 25
 * from made-up roads and places: two of segments (one row group around Portugal, with a road in Badajoz, a street and a
 * railway among its rows, and one row group in Paris; and a file with nothing but Paris), in version 1
 * data pages as Overture's writer makes them, and one of divisions, in version 2 pages, which newer writers prefer.
 */
const fixture = (name: string): Uint8Array => readFixtureBytes(new URL(`./fixtures/${name}`, import.meta.url));
const PORTUGAL = fixture("segments-portugal.parquet");
const FILES: ReadonlyMap<string, Uint8Array> = new Map([
  ["release/2026-12-16.0/theme=transportation/type=segment/part-00000.zstd.parquet", fixture("segments-elsewhere.parquet")],
  ["release/2026-12-16.0/theme=transportation/type=segment/part-00001.zstd.parquet", PORTUGAL],
  ["release/2026-12-16.0/theme=divisions/type=division/part-00000.zstd.parquet", fixture("divisions.parquet")],
  // Still being uploaded: only its first file is there.
  ["release/2027-01-20.0/theme=transportation/type=segment/part-00000.zstd.parquet", fixture("segments-elsewhere.parquet")],
]);
const UPLOADED: ReadonlyMap<string, string> = new Map([
  ["2026-12-16.0", "2026-12-16T17:52:11.000Z"],
  ["2027-01-20.0", "2027-01-20T17:52:11.000Z"],
]);
const NOW = "2027-01-20T20:00:00.000Z";

interface Bucket {
  fetcher: typeof fetch;
  requests: string[];
}

/** Overture's bucket, holding the fixtures: listings, and ranges bound to a version. `fail` answers a request in its place. */
function bucket(fail: (request: Request, count: number) => Response | undefined = () => undefined): Bucket {
  const requests: string[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    requests.push(`${url.pathname}${url.search} ${request.headers.get("range") ?? ""}`.trim());
    const failure = fail(request, requests.length);
    if (failure) return failure;
    if (url.pathname === "/") {
      const prefix = url.searchParams.get("prefix")!;
      const entries = url.searchParams.has("delimiter")
        ? [...UPLOADED.keys()].map((name) => `<CommonPrefixes><Prefix>release/${name}/</Prefix></CommonPrefixes>`)
        : [...FILES]
            .filter(([key]) => key.startsWith(prefix))
            .map(
              ([key, bytes]) =>
                `<Contents><Key>${key}</Key><LastModified>${UPLOADED.get(key.split("/")[1]!)}</LastModified><ETag>&quot;v1&quot;</ETag><Size>${bytes.byteLength}</Size></Contents>`,
            );
      return new Response(`<ListBucketResult><IsTruncated>false</IsTruncated>${entries.join("")}</ListBucketResult>`);
    }
    const file = FILES.get(url.pathname.slice(1));
    const range = /^bytes=(\d+)-(\d+)$/.exec(request.headers.get("range") ?? "");
    if (!file || !range || request.headers.get("if-match") !== '"v1"') return new Response(null, { status: 412 });
    return new Response(file.slice(Number(range[1]), Number(range[2]) + 1), { status: 206 });
  };
  return { fetcher, requests };
}

async function collect(slug: string, fetcher: typeof fetch, release?: string) {
  const { resolved, collector } = await feedCollection(slug, { fetcher, now: () => new Date(NOW) });
  const request: CollectionRequest = {
    protocol: NORMALIZED_PROTOCOL,
    slug,
    configHash: resolved.configHash,
    mode: { kind: "live" },
    limits: { sourceBytes: 1_000_000, outputBytes: 1_000_000, recordBytes: MAX_RECORD_BYTES, records: 100 },
    deadline: "2027-01-20T20:01:00.000Z",
    observedAt: NOW,
  };
  if (release) request.checkpoint = { normalizer: collector.normalizer, state: { release } };
  const result = await collectNormalized(request, collector);
  if (result.kind !== "batch") return { result, header: undefined, rows: new Map<string, JsonObject>() };
  const frames = (await new Response(result.stream).text())
    .split("\n")
    .filter(Boolean)
    .map((line) => jsonAs<{ type: string; value?: { entityKey: string; payload: JsonObject } }>(line));
  return {
    result,
    header: frames[0],
    rows: new Map(frames.flatMap((frame) => (frame.type === "record" && frame.value ? [[frame.value.entityKey, frame.value.payload] as const] : []))),
  };
}

describe("Overture's roads", () => {
  it("are the wanted classes' segments that fall on Portugal, from the newest finished release", async () => {
    const { fetcher, requests } = bucket();
    const { header, rows } = await collect("overture-main-roads-feed", fetcher);
    // Not Badajoz, Paris, the street or the railway.
    expect([...rows.keys()].sort()).toEqual(["motorway-lisbon", "primary-funchal", "primary-link", "primary-parts", "primary-timed"]);
    expect(rows.get("motorway-lisbon")).toEqual({
      id: "motorway-lisbon",
      name: "Autoestrada do Norte",
      ref: "A 1; E 1",
      class: "motorway",
      link: false,
      max_speed_kmh: 120,
      one_way: "forward",
      region: "Mainland",
      geometry: {
        type: "LineString",
        coordinates: [
          [-9.15, 38.75],
          [-9.14, 38.76],
          [-9.13, 38.77],
        ],
      },
    });
    expect(rows.get("primary-funchal")).toMatchObject({ region: "Madeira", name: "Via Rápida", ref: null, max_speed_kmh: null, one_way: null });
    expect(JSON.stringify(header)).toContain('"release":"2026-12-16.0"');
    // The row group in Paris, and the file that holds nothing else, are never read past their footers.
    expect(requests.filter((request) => request.includes("part-00000"))).toHaveLength(2);
    expect(requests.filter((request) => request.includes("part-00001"))).toHaveLength(5);
  });

  it("state a limit and a direction only where they hold for every vehicle, all day, along most of the segment", async () => {
    const { rows } = await collect("overture-main-roads-feed", bucket().fetcher);
    expect(rows.get("primary-parts")).toMatchObject({ max_speed_kmh: 90, one_way: null });
    expect(rows.get("primary-link")).toMatchObject({ link: true, max_speed_kmh: null, one_way: "backward" });
    expect(rows.get("primary-timed")).toMatchObject({ max_speed_kmh: null, one_way: null });
  });

  it("are not read again until there is a new release", async () => {
    const { fetcher, requests } = bucket();
    expect((await collect("overture-main-roads-feed", fetcher, "2026-12-16.0")).result.kind).toBe("unchanged");
    expect(requests).toHaveLength(3);
    expect((await collect("overture-main-roads-feed", fetcher, "2026-11-18.0")).rows.size).toBe(5);
  });

  it("survive a dropped request, and fail when the bucket keeps failing", async () => {
    const once = bucket((_, count) => (count === 5 ? new Response(null, { status: 503 }) : undefined));
    expect((await collect("overture-main-roads-feed", once.fetcher)).rows.size).toBe(5);
    const always = bucket((request) => (request.headers.has("range") ? new Response(null, { status: 503 }) : undefined));
    await expect(collect("overture-main-roads-feed", always.fetcher)).resolves.toMatchObject({ result: { kind: "failure" } });
  });
});

describe("Overture's localities", () => {
  it("are Portugal's settlements, with what they belong to and are the seat of", async () => {
    const { rows } = await collect("overture-localities-feed", bucket().fetcher);
    expect([...rows.keys()].sort()).toEqual(["alfama", "corvo", "evora"]);
    expect(rows.get("evora")).toEqual({
      id: "evora",
      name: "Évora",
      kind: "locality",
      class: "city",
      municipality: "Évora",
      district: "Évora",
      municipal_seat: true,
      district_seat: true,
      population: 53591,
      wikidata: "Q179948",
      region: "Mainland",
      latitude: 38.5707,
      longitude: -7.9077,
    });
    expect(rows.get("corvo")).toMatchObject({ municipality: "Corvo", municipal_seat: true, district_seat: false, region: "Azores", population: null });
    expect(rows.get("alfama")).toMatchObject({ kind: "neighborhood", class: null, municipality: "Lisboa", district: null, municipal_seat: false });
  });
});

describe("Overture's Parquet", () => {
  const footerLength = new DataView(PORTUGAL.buffer, PORTUGAL.byteOffset + PORTUGAL.byteLength - 8, 4).getUint32(0, true);
  const footer = PORTUGAL.subarray(PORTUGAL.byteLength - 8 - footerLength, PORTUGAL.byteLength - 8);
  const REF = "routes.list.element.ref";

  it("keeps nested lists beside the rows they belong to", () => {
    const [group] = parseFooter(footer, PORTUGAL.byteLength, new Set([REF]));
    expect([...group!.chunks.keys()]).toEqual([REF]);
    const { leaf, start, length } = group!.chunks.get(REF)!;
    const column = decodeColumn(PORTUGAL.subarray(start, start + length), leaf, group!.rows);
    expect(listsOf(column, [0, 1]).map((list) => list.map((element) => text(element.values[0])))).toEqual([["A 1", null, "E 1", "A 1"], []]);
    expect(() => decodeColumn(PORTUGAL.subarray(start, start + length), leaf, group!.rows + 1)).toThrow(/rows of a row group/);
    expect(() => decodeColumn(PORTUGAL.subarray(start, start + length - 5), leaf, group!.rows)).toThrow(GatekeeperError);
  });

  it("refuses a footer cut short, or one that points outside its file", () => {
    expect(() => parseFooter(footer.subarray(0, 400), PORTUGAL.byteLength, new Set([REF]))).toThrow(GatekeeperError);
    expect(() => parseFooter(footer, footer.byteLength + 100, new Set([REF]))).toThrow(/outside the file/);
  });
});

describe("An Overture feed's configuration", () => {
  it("names localities, or roads of classes there are", () => {
    expect(validateOvertureFeedConfig({ feed: "roads", classes: "motorway,trunk" })).toEqual({ feed: "roads", classes: "motorway,trunk" });
    expect(validateOvertureFeedConfig({ feed: "localities" })).toEqual({ feed: "localities" });
    for (const config of [
      { feed: "roads" },
      { feed: "roads", classes: "residential" },
      { feed: "roads", classes: "trunk,trunk" },
      { feed: "localities", classes: "trunk" },
      { feed: "places" },
      { feed: "localities", country: "ES" },
    ])
      expect(() => validateOvertureFeedConfig(config)).toThrow(GatekeeperError);
  });
});
