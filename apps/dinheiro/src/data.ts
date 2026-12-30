import {
  askedNif,
  type Contract,
  councilPath,
  type CouncilThemes,
  type Grantor,
  type GrantorRecipients,
  grantorPath,
  type Home,
  LONG_PREFIX,
  plain,
  type RecipientSummary,
  type SearchShard,
  searchPath,
  SHORT_PREFIX,
  words,
} from "./format.ts";
import { kindOf } from "./kind.ts";
import { type Organisation, organisationPath } from "./organisation.ts";
import { type Recipient, recipientOf } from "./recipient.ts";
import { type Signals, signalsPath } from "./signals.ts";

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

export const readCouncilThemes = (nif: string): Promise<CouncilThemes | undefined> => file(councilPath(nif));

export const readSignals = (nif: string): Promise<Signals | undefined> => file(signalsPath(nif));

const asked = new Map<string, Promise<Organisation>>();

/** Everything the lists say of one organisation, in one request to the site's own Worker, kept for this visit. */
function readOrganisation(nif: string): Promise<Organisation> {
  let reading = asked.get(nif);
  if (!reading) {
    reading = fetch(organisationPath(nif)).then(async (response) => {
      if (!response.ok) throw new Error(`${nif}: ${response.status}`);
      // SAFETY: the Worker answers this path with what `askOrganisation` returns.
      return (await response.json()) as Organisation;
    });
    reading.catch(() => asked.delete(nif));
    asked.set(nif, reading);
  }
  return reading;
}

const opened = new Map<string, Promise<Recipient | undefined>>();

/** One organisation, asked for now and kept for this visit; nothing about it is stored with the site. */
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
  const { subsidies, entity } = await readOrganisation(nif);
  const recipient = recipientOf(subsidies, entity);
  if (recipient) return recipient;
  // IMPIC's register is read once a month: a first contract may be newer than it.
  const name = (await readContracts(nif))[0]?.winner;
  return name === undefined ? undefined : { name, kind: kindOf(name), rows: [] };
}

export interface WonContract extends Contract {
  year: number;
}

const won = new Map<string, Promise<WonContract[]>>();

/** Every contract one organisation won, the latest signed first. */
export function readContracts(nif: string): Promise<WonContract[]> {
  let reading = won.get(nif);
  if (!reading) {
    reading = readOrganisation(nif).then(({ contracts }) =>
      contracts
        .flatMap(({ year, rows }) => rows.map((contract) => ({ ...contract, year })))
        .toSorted((a, b) => signed(b).localeCompare(signed(a)) || (b.price ?? 0) - (a.price ?? 0)),
    );
    reading.catch(() => won.delete(nif));
    won.set(nif, reading);
  }
  return reading;
}

const signed = (contract: Contract): string => contract.signedDate ?? contract.publishedDate ?? "";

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
