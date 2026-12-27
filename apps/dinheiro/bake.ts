/**
 * Makes the site's data from open-data.pt and nothing else: `pnpm --filter @open-data-pt/dinheiro bake`.
 *
 * An organisation's own page asks the API for its rows when it is opened. What is here is what no single
 * organisation's rows can answer: finding one by a word of its name, who each body gave to, and the totals.
 * It is written under `public/data/` as small files, which are built with the site and never checked in.
 *
 * It takes a million rows, which IGF publishes once a year and which take minutes to read. So a digest of each list is
 * published with the site, and a list that has not changed since is taken from its digest. `BAKE_AFRESH=1` reads them all.
 */

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { Compiler } from "./src/compile.ts";
import { digestRegister, digestSubsidies, type SubsidyDigest } from "./src/digest.ts";
import { CONTRACT_YEARS, contractList, listYear, PROCUREMENT, type Source } from "./src/format.ts";
import { type ContractDigest, digestContracts, SIGNAL_COUNCILS, signalsOf, signalsPath } from "./src/signals.ts";

/** open-data.pt, or a kernel run with `pnpm dev` when `OPEN_DATA_API` names one. */
const ORIGIN = process.env["OPEN_DATA_API"] ?? "https://open-data.pt";
/** The site as it is now, with the digests its last build made. */
const SITE = process.env["DINHEIRO_SITE"] ?? "https://dinheiro.open-data.pt";
const API = `${ORIGIN}/api/products`;
/** Every list there is: a total made without one of them would be wrong and look right. Add a year with its feed. */
const YEARS = [2020, 2021, 2022, 2023, 2024, 2025];

interface Product {
  slug: string;
  title: string;
  attribution: string;
  licence: { name: string };
  updatedAt: string;
  rowCount: number;
}

async function answer(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

const sourceOf = (product: Product): Source => ({
  product: product.slug,
  title: product.title,
  attribution: product.attribution,
  licence: product.licence.name,
  rows: product.rowCount,
  updatedAt: product.updatedAt,
});

/** Lists read at once. Each is some 150 MB of JSON. */
const READERS = 3;
/** The API's answers may come from a cache this old, so rows read sooner after a change may be the ones before it. */
const CACHED_MS = 10 * 60_000;
/** The code a digest comes from: when it changes, digests made by the old one are not used. */
const MADE_BY = ["digest", "format", "signals", "theme"]
  .reduce((hash, name) => hash.update(readFileSync(new URL(`src/${name}.ts`, import.meta.url))), createHash("sha256"))
  .digest("hex");

interface Published<Digest> {
  madeBy: string;
  updatedAt: string;
  digest: Digest;
}

const digestPath = (product: Product): string => `lists/${product.slug}.json`;

/** The digest the site was last built with, if the list and the code that made it are still the same. */
async function published<Digest>(product: Product): Promise<Published<Digest> | undefined> {
  if (process.env["BAKE_AFRESH"]) return undefined;
  try {
    const response = await fetch(`${SITE}/data/${digestPath(product)}`);
    // The site answers a path it does not have with its own page.
    if (!response.ok || !response.headers.get("content-type")?.includes("json")) return undefined;
    // SAFETY: only this script writes these files, and `madeBy` says whether it was this version of it.
    const last = (await response.json()) as Published<Digest>;
    return last.madeBy === MADE_BY && last.updatedAt === product.updatedAt ? last : undefined;
  } catch (error) {
    console.warn(`${product.slug}: no digest from ${SITE}, ${String(error)}`);
    return undefined;
  }
}

async function read<Row>(product: Product): Promise<Row[]> {
  // SAFETY: `/records/all` answers `{ data: [...] }`, and each caller names the product whose rows it reads.
  const { data } = (await (await answer(`${API}/${product.slug}/records/all`)).json()) as { data: Row[] };
  if (data.length === 0) throw new Error(`${product.slug} has no rows yet`);
  if (data.length !== product.rowCount) throw new Error(`${product.slug} has ${product.rowCount} rows and ${data.length} were read`);
  return data;
}

const digests: [path: string, content: Published<unknown>][] = [];
async function digestOf<Row, Digest>(product: Product, make: (rows: Row[]) => Digest): Promise<Digest> {
  const last = await published<Digest>(product);
  const digest = last?.digest ?? make(await read<Row>(product));
  if (last || Date.now() - Date.parse(product.updatedAt) > CACHED_MS) digests.push([digestPath(product), { madeBy: MADE_BY, updatedAt: product.updatedAt, digest }]);
  console.log(`${product.slug}: ${product.rowCount} rows, ${last ? "unchanged since the last build" : "read"}`);
  return digest;
}

// SAFETY: the catalog answers `{ data: [...] }`, of which these are the fields read.
const { data: catalog } = (await (await answer(API)).json()) as { data: Product[] };
const lists = catalog.filter((product) => listYear(product.slug) !== undefined).toSorted((a, b) => a.slug.localeCompare(b.slug));
const missing = YEARS.filter((year) => !lists.some((product) => listYear(product.slug) === year));
if (missing.length > 0) throw new Error(`${ORIGIN} does not serve IGF's lists of ${missing.join(", ")}`);

const register = catalog.find((product) => product.slug === PROCUREMENT);
if (!register) throw new Error(`${ORIGIN} does not serve ${PROCUREMENT}`);

const years = new Map<Product, SubsidyDigest>();
const waiting = [...lists];
async function reader(): Promise<void> {
  for (let product = waiting.shift(); product; product = waiting.shift()) years.set(product, await digestOf(product, digestSubsidies));
}
const [contracts] = await Promise.all([digestOf(register, digestRegister), ...Array.from({ length: READERS }, reader)]);

/** Every year of contracts, for what no one organisation's own can answer. Nothing, unless all of them say what they were based on. */
const contractYears = new Map<number, ContractDigest>();
const contractLists = CONTRACT_YEARS.map((year) => {
  const product = catalog.find(({ slug }) => slug === contractList(year));
  if (!product) throw new Error(`${ORIGIN} does not serve ${contractList(year)}`);
  return { year, product };
});
const unread = [...contractLists];
async function contractReader(): Promise<void> {
  for (let next = unread.shift(); next; next = unread.shift()) {
    const digest = await digestOf(next.product, digestContracts);
    if (digest) contractYears.set(next.year, digest);
  }
}
await Promise.all(Array.from({ length: READERS }, contractReader));
const signalled = contractYears.size === contractLists.length;
if (!signalled) console.warn(`No signals: ${contractLists.length - contractYears.size} years of contracts do not say yet what they were based on`);

const compiler = new Compiler();
for (const product of lists) {
  const digest = years.get(product);
  if (digest) compiler.addYear(listYear(product.slug) ?? 0, digest);
}
compiler.addRegister(contracts);
const sources = [...lists, register].map(sourceOf);

const subsidyYears = new Map([...years].map(([product, digest]) => [listYear(product.slug) ?? 0, digest]));
const signals = signalled ? SIGNAL_COUNCILS.map((nif) => [signalsPath(nif), signalsOf(nif, contractYears, subsidyYears)] as const) : [];

const target = resolve(import.meta.dirname, "public/data");
rmSync(target, { recursive: true, force: true });
let files = 0;
let bytes = 0;
let largest = 0;
const made = new Set<string>();
for (const [path, content] of [...compiler.files(sources, new Date().toISOString()), ...signals, ...digests]) {
  const file = resolve(target, path);
  // Paths are made from tax numbers and names in the lists: none may lead out of the folder.
  if (!file.startsWith(`${target}${sep}`)) throw new Error(`${path} is outside ${target}`);
  if (!made.has(dirname(file))) mkdirSync(dirname(file), { recursive: true });
  made.add(dirname(file));
  const text = JSON.stringify(content);
  writeFileSync(file, text);
  files += 1;
  bytes += text.length;
  largest = Math.max(largest, text.length);
}
console.log(`${files} files, ${Math.round(bytes / 1e6)} MB, the largest ${Math.round(largest / 1e3)} kB`);
