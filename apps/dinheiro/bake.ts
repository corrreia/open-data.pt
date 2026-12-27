/**
 * Makes the site's data from open-data.pt and nothing else: `pnpm --filter @open-data-pt/dinheiro bake`.
 *
 * An organisation's own page asks the API for its rows when it is opened. What is here is what no single
 * organisation's rows can answer: finding one by a word of its name, who each body gave to, and the totals.
 * That takes reading a million rows, which IGF publishes once a year, so it is done once, before the build,
 * and written under `public/data/` as small files. They are built with the site and never checked in.
 */

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { Compiler } from "./src/compile.ts";
import { listYear, PROCUREMENT, type ProcurementEntity, type Source, type Subsidy } from "./src/format.ts";

/** open-data.pt, or a kernel run with `pnpm dev` when `OPEN_DATA_API` names one. */
const ORIGIN = process.env["OPEN_DATA_API"] ?? "https://open-data.pt";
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

async function read<Row>(product: Product): Promise<Row[]> {
  // SAFETY: `/records/all` answers `{ data: [...] }`, and each caller names the product whose rows it reads.
  const { data } = (await (await answer(`${API}/${product.slug}/records/all`)).json()) as { data: Row[] };
  if (data.length === 0) throw new Error(`${product.slug} has no rows yet`);
  console.log(`${product.slug}: ${data.length} rows`);
  return data;
}

// SAFETY: the catalog answers `{ data: [...] }`, of which these are the fields read.
const { data: catalog } = (await (await answer(API)).json()) as { data: Product[] };
const lists = catalog.filter((product) => listYear(product.slug) !== undefined).toSorted((a, b) => a.slug.localeCompare(b.slug));
const missing = YEARS.filter((year) => !lists.some((product) => listYear(product.slug) === year));
if (missing.length > 0) throw new Error(`${ORIGIN} does not serve IGF's lists of ${missing.join(", ")}`);

const compiler = new Compiler();
const sources: Source[] = [];
for (const product of lists) {
  compiler.addYear(listYear(product.slug) ?? 0, await read<Subsidy>(product));
  sources.push(sourceOf(product));
}
const contracts = catalog.find((product) => product.slug === PROCUREMENT);
if (!contracts) throw new Error(`${ORIGIN} does not serve ${PROCUREMENT}`);
compiler.addRegister(await read<ProcurementEntity>(contracts));
sources.push(sourceOf(contracts));

const target = resolve(import.meta.dirname, "public/data");
rmSync(target, { recursive: true, force: true });
let files = 0;
let bytes = 0;
let largest = 0;
const made = new Set<string>();
for (const [path, content] of compiler.files(sources, new Date().toISOString())) {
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
