import {
  askedNif,
  type Contract,
  CONTRACT_YEARS,
  contractList,
  type Grantor,
  type GrantorRecipients,
  grantorPath,
  type Home,
  LONG_PREFIX,
  plain,
  listYear,
  PROCUREMENT,
  type ProcurementEntity,
  type RecipientSummary,
  type SearchShard,
  type Subsidy,
  searchPath,
  SHORT_PREFIX,
  words,
} from "./format.ts";
import { kindOf } from "./kind.ts";
import { type Recipient, recipientOf } from "./recipient.ts";

const read = new Map<string, Promise<unknown>>();

/** One of the baked files, read once per visit; `undefined` when there is none, which is how an unknown number or word answers. */
function file<Content>(path: string): Promise<Content | undefined> {
  let reading = read.get(path);
  if (!reading) {
    reading = fetch(`/data/${path}`).then(async (response) => {
      // Static assets answer a missing file with the page itself.
      if (response.ok && response.headers.get("content-type")?.includes("json")) return response.json();
      if (response.ok || response.status === 404) return undefined;
      throw new Error(`${path}: ${response.status}`);
    });
    reading.catch(() => read.delete(path));
    read.set(path, reading);
  }
  // SAFETY: bake.ts writes each path with the type its caller names.
  return reading as Promise<Content | undefined>;
}

async function needed<Content>(path: string): Promise<Content> {
  const content = await file<Content>(path);
  if (content === undefined) throw new Error(`${path} is missing`);
  return content;
}

export const readHome = (): Promise<Home> => needed("home.json");
export const readGrantors = (): Promise<Grantor[]> => needed("grantors.json");
export const readGrantorRecipients = (nif: string): Promise<GrantorRecipients | undefined> => file(grantorPath(nif));

/** open-data.pt, or a kernel run with `pnpm dev` when `VITE_OPEN_DATA_API` names one. */
const API = `${import.meta.env["VITE_OPEN_DATA_API"] ?? "https://open-data.pt"}/api/products`;

/** The records of a product whose ids start with `prefix`: few, however large the product. */
async function records<Row>(product: string, prefix: string): Promise<Row[]> {
  const rows: Row[] = [];
  let cursor: string | undefined;
  do {
    const query = new URLSearchParams({ idPrefix: prefix, limit: "500" });
    if (cursor) query.set("cursor", cursor);
    const response = await fetch(`${API}/${product}/records?${query}`);
    if (!response.ok) throw new Error(`${product}: ${response.status}`);
    // SAFETY: the records endpoint answers `{ data, nextCursor }`, and each caller names the product whose rows it reads.
    const page = (await response.json()) as { data: Row[]; nextCursor?: string };
    rows.push(...page.data);
    cursor = page.nextCursor;
  } while (cursor);
  return rows;
}

const opened = new Map<string, Promise<Recipient | undefined>>();

/** One organisation, asked of the API now and kept for this visit; nothing about it is stored with the site. */
export function readRecipient(nif: string): Promise<Recipient | undefined> {
  let reading = opened.get(nif);
  if (!reading) {
    reading = askRecipient(nif);
    reading.catch(() => opened.delete(nif));
    opened.set(nif, reading);
  }
  return reading;
}

async function askRecipient(nif: string): Promise<Recipient | undefined> {
  const { sources } = await readHome();
  const [lists, entities] = await Promise.all([
    Promise.all(
      sources.flatMap(({ product }) => {
        const year = listYear(product);
        return year === undefined ? [] : [records<Subsidy>(product, `${nif}-`).then((rows) => ({ year, rows }))];
      }),
    ),
    records<ProcurementEntity>(PROCUREMENT, nif),
  ]);
  const recipient = recipientOf(
    lists,
    entities.find((entity) => entity.nifEntidade === nif),
  );
  if (recipient) return recipient;
  // IMPIC's register is read once a month: a first contract may be newer than it.
  const name = (await readLatestContracts(nif))?.contracts[0]?.winner;
  return name === undefined ? undefined : { name, kind: kindOf(name), rows: [] };
}

const contracts = new Map<string, Promise<Contract[]>>();

/** The contracts one organisation won in one year, the latest signed first; asked for when the year is opened. */
export function readContracts(nif: string, year: number): Promise<Contract[]> {
  const key = `${nif} ${year}`;
  let reading = contracts.get(key);
  if (!reading) {
    reading = records<Contract>(contractList(year), `${nif}-`).then((rows) => rows.toSorted((a, b) => signed(b).localeCompare(signed(a)) || (b.price ?? 0) - (a.price ?? 0)));
    reading.catch(() => contracts.delete(key));
    contracts.set(key, reading);
  }
  return reading;
}

const signed = (contract: Contract): string => contract.signedDate ?? contract.publishedDate ?? "";

/** The newest year with contracts, reading no further back than it takes. */
export async function readLatestContracts(nif: string): Promise<{ year: number; contracts: Contract[] } | undefined> {
  for (const year of CONTRACT_YEARS) {
    const won = await readContracts(nif, year);
    if (won.length > 0) return { year, contracts: won };
  }
  return undefined;
}

export interface Found {
  grantors: Grantor[];
  recipients: RecipientSummary[];
  /** Whether smaller recipients may be missing: the words were too common. */
  cut: boolean;
}

/** Whether every word asked for starts a word of the name. */
export function matches(name: string, asked: string[]): boolean {
  const spaced = ` ${plain(name)}`;
  return asked.every((word) => spaced.includes(` ${word}`));
}

/** The file that answers one word, the narrowest there is. */
async function shardFor(word: string): Promise<SearchShard> {
  const short = await file<SearchShard>(searchPath(word.slice(0, SHORT_PREFIX)));
  if (!short) return { cut: false, recipients: [] };
  if (!short.cut || word.length < LONG_PREFIX) return short;
  return (await file<SearchShard>(searchPath(word.slice(0, LONG_PREFIX)))) ?? { cut: false, recipients: [] };
}

export async function search(query: string): Promise<Found> {
  const number = askedNif(query);
  if (number !== undefined) {
    const [grantors, recipient] = await Promise.all([readGrantors(), readRecipient(number)]);
    const amount = recipient?.rows.reduce((sum, row) => sum + row.amount, 0) ?? 0;
    return {
      grantors: grantors.filter((grantor) => grantor.nif === number),
      recipients: recipient ? [[number, recipient.name, amount, recipient.rows.length, recipient.kind, recipient.contracts]] : [],
      cut: false,
    };
  }
  const asked = plain(query).split(" ").filter(Boolean);
  const [grantors, shards] = await Promise.all([readGrantors(), Promise.all(words(query).map(shardFor))]);
  // Each file holds every match for its own word unless it is cut, so a whole one answers for all the words.
  const best = shards.toSorted((a, b) => Number(a.cut) - Number(b.cut) || a.recipients.length - b.recipients.length)[0];
  return {
    grantors: grantors.filter((grantor) => matches(grantor.name, asked)),
    recipients: (best?.recipients ?? []).filter((summary) => matches(summary[1], asked)),
    cut: best?.cut ?? false,
  };
}
