/**
 * Makes the site's data from open-data.pt and nothing else: `pnpm --filter @open-data-pt/dinheiro bake`.
 *
 * The lists hold a million rows, which no phone should download to show one association, and IGF publishes
 * them once a year. So they are read once, before the build, and written under `public/data/` as thousands of
 * small files, one of which answers each page. They are built with the site and never checked in.
 */

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { Compiler, type ProcurementEntity, type Subsidy } from "./src/compile.ts";
import type { Source } from "./src/format.ts";

/** open-data.pt, or a kernel run with `pnpm dev` when `OPEN_DATA_API` names one. */
const ORIGIN = process.env["OPEN_DATA_API"] ?? "https://open-data.pt";
const API = `${ORIGIN}/api/products`;
const LISTS = /^igf-public-subsidies-(\d{4})$/;
/** Every list there is: a total made without one of them would be wrong and look right. Add a year with its feed. */
const YEARS = [2020, 2021, 2022, 2023, 2024, 2025];
const CONTRACTS = "base-procurement-entities";

interface Product {
  slug: string;
  title: string;
  attribution: string;
  licence: { name: string };
  updatedAt: string;
}

async function answer(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

async function read<Row>(product: Product): Promise<{ rows: Row[]; source: Source }> {
  // SAFETY: `/records/all` answers `{ data: [...] }`, and each caller names the product whose rows it reads.
  const { data } = (await (await answer(`${API}/${product.slug}/records/all`)).json()) as { data: Row[] };
  if (data.length === 0) throw new Error(`${product.slug} has no rows yet`);
  console.log(`${product.slug}: ${data.length} rows`);
  return {
    rows: data,
    source: { product: product.slug, title: product.title, attribution: product.attribution, licence: product.licence.name, rows: data.length, updatedAt: product.updatedAt },
  };
}

// SAFETY: the catalog answers `{ data: [...] }`, of which these are the fields read.
const { data: catalog } = (await (await answer(API)).json()) as { data: Product[] };
const lists = catalog.filter((product) => LISTS.test(product.slug)).toSorted((a, b) => a.slug.localeCompare(b.slug));
const missing = YEARS.filter((year) => !lists.some((product) => product.slug.endsWith(`-${year}`)));
if (missing.length > 0) throw new Error(`${ORIGIN} does not serve IGF's lists of ${missing.join(", ")}`);

const compiler = new Compiler();
const sources: Source[] = [];
for (const product of lists) {
  const { rows, source } = await read<Subsidy>(product);
  compiler.addYear(Number(LISTS.exec(product.slug)?.[1]), rows);
  sources.push(source);
}
const contracts = catalog.find((product) => product.slug === CONTRACTS);
if (!contracts) throw new Error(`${ORIGIN} does not serve ${CONTRACTS}`);
const { rows, source } = await read<ProcurementEntity>(contracts);
compiler.addContracts(rows);
sources.push(source);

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
