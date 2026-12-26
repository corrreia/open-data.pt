import {
  type Grantor,
  type GrantorRecipients,
  grantorPath,
  type Home,
  LONG_PREFIX,
  plain,
  type Recipient,
  recipientPath,
  type RecipientShard,
  type RecipientSummary,
  type SearchShard,
  searchPath,
  SHORT_PREFIX,
  type Source,
  words,
  type YearAmounts,
} from "./format.ts";
import { kindOf } from "./kind.ts";

/** One row of `igf-public-subsidies-<year>`, as open-data.pt serves it. */
export interface Subsidy {
  grantorTaxId: string;
  grantor: string;
  recipientTaxId: string;
  recipient: string;
  amount: number;
  decisionDate: string | null;
  purpose: string | null;
}

/** One row of `base-procurement-entities`. */
export interface ProcurementEntity {
  nifEntidade: string;
  totAdjudicatario: number;
  totValorContratIni: number;
}

/**
 * Fundo de Contragarantia Mútuo reports the guarantees it gives on bank loans, thousands of them word for
 * word the same, dated 1998. No money changes hands unless a loan fails, so they are not added to anything.
 */
const GUARANTEE_FUND = "504441434";

/** Recipients of each kind listed on a grantor's page. */
const LISTED_PER_KIND = 600;
/** Entries in a file for three letters, and in one for five: enough for a name and one more word to find it. */
const SHORT_SHARD = 2_500;
const LONG_SHARD = 6_000;

interface Tally {
  amount: number;
  subsidies: number;
}

const cents = (amount: number): number => Math.round(amount * 100) / 100;

function add(tallies: Map<string, Tally>, key: string, amount: number): void {
  const tally = tallies.get(key);
  if (tally) {
    tally.amount += amount;
    tally.subsidies += 1;
  } else tallies.set(key, { amount, subsidies: 1 });
}

const largestFirst = (a: RecipientSummary, b: RecipientSummary): number => b[2] - a[2] || a[1].localeCompare(b[1], "pt");

/** Collects the lists year by year, oldest first, and writes them out as the files the pages read. */
export class Compiler {
  private readonly recipients = new Map<string, Recipient>();
  private readonly shards = new Map<string, { purposes: string[]; index: Map<string, number> }>();
  private readonly grantors = new Map<string, Grantor>();
  private readonly given = new Map<string, Map<string, Tally>>();
  private readonly byYear: YearAmounts = {};
  private subsidies = 0;

  addYear(year: number, rows: Iterable<Subsidy>): void {
    for (const row of rows) this.add(year, row);
  }

  addContracts(entities: Iterable<ProcurementEntity>): void {
    for (const entity of entities) {
      const recipient = this.recipients.get(entity.nifEntidade);
      if (recipient && entity.totAdjudicatario > 0) recipient.contracts = [entity.totAdjudicatario, cents(entity.totValorContratIni)];
    }
  }

  private add(year: number, row: Subsidy): void {
    const name = row.recipient.trim();
    let recipient = this.recipients.get(row.recipientTaxId);
    if (!recipient) {
      recipient = { name, kind: "other", rows: [] };
      this.recipients.set(row.recipientTaxId, recipient);
    }
    // Names are typed again every year: the latest one stands.
    recipient.name = name;

    let grantor = this.grantors.get(row.grantorTaxId);
    if (!grantor) {
      grantor = { nif: row.grantorTaxId, name: row.grantor, total: 0, associations: 0, subsidies: 0, recipients: 0, byYear: {} };
      if (row.grantorTaxId === GUARANTEE_FUND) grantor.guarantees = true;
      this.grantors.set(row.grantorTaxId, grantor);
      this.given.set(row.grantorTaxId, new Map());
    }
    grantor.name = row.grantor.trim();
    if (/^(municipio|camara municipal) d/.test(plain(grantor.name))) grantor.municipality = true;
    grantor.total += row.amount;
    grantor.subsidies += 1;
    grantor.byYear[year] = (grantor.byYear[year] ?? 0) + row.amount;
    add(this.given.get(row.grantorTaxId) ?? new Map(), row.recipientTaxId, row.amount);

    if (grantor.guarantees) {
      const [count, amount] = recipient.guarantees ?? [0, 0];
      recipient.guarantees = [count + 1, amount + row.amount];
      return;
    }
    recipient.rows.push([year, row.grantorTaxId, row.amount, row.decisionDate, this.purpose(row)]);
    this.byYear[year] = (this.byYear[year] ?? 0) + row.amount;
    this.subsidies += 1;
  }

  /** Purposes repeat by the thousand: each file keeps every one of its own once. */
  private purpose(row: Subsidy): number {
    const path = recipientPath(row.recipientTaxId);
    let shard = this.shards.get(path);
    if (!shard) {
      shard = { purposes: [], index: new Map() };
      this.shards.set(path, shard);
    }
    const text = row.purpose ?? "";
    let index = shard.index.get(text);
    if (index === undefined) {
      index = shard.purposes.push(text) - 1;
      shard.index.set(text, index);
    }
    return index;
  }

  *files(sources: Source[], bakedAt: string): Generator<[path: string, content: Home | Grantor[] | RecipientShard | GrantorRecipients | SearchShard]> {
    const shards = new Map<string, RecipientShard>();
    const summaries: RecipientSummary[] = [];
    for (const [nif, recipient] of this.recipients) {
      recipient.kind = kindOf(recipient.name);
      if (recipient.guarantees) recipient.guarantees[1] = cents(recipient.guarantees[1]);
      const path = recipientPath(nif);
      const shard = shards.get(path) ?? { purposes: this.shards.get(path)?.purposes ?? [], recipients: {} };
      shard.recipients[nif] = recipient;
      shards.set(path, shard);
      const amount = recipient.rows.reduce((sum, row) => sum + row[2], 0);
      summaries.push([nif, recipient.name, cents(amount), recipient.rows.length, recipient.kind]);
    }
    yield* shards;

    for (const [nif, tallies] of this.given) {
      const listed = this.summarize(tallies);
      const counts = { association: 0, company: 0, other: 0 };
      const recipients = listed.filter((summary) => (counts[summary[4]] += 1) <= LISTED_PER_KIND);
      yield [grantorPath(nif), { recipients, counts }];
      const grantor = this.grantors.get(nif);
      if (!grantor) continue;
      grantor.recipients = listed.length;
      grantor.total = cents(grantor.total);
      grantor.associations = cents(listed.reduce((sum, summary) => (summary[4] === "association" ? sum + summary[2] : sum), 0));
      for (const [year, amount] of Object.entries(grantor.byYear)) grantor.byYear[year] = cents(amount);
    }
    yield ["grantors.json", [...this.grantors.values()].toSorted((a, b) => b.total - a.total)];

    const years = Object.keys(this.byYear).map(Number);
    for (const year of years) this.byYear[year] = cents(this.byYear[year] ?? 0);
    yield [
      "home.json",
      {
        bakedAt,
        sources,
        years,
        byYear: this.byYear,
        total: cents(Object.values(this.byYear).reduce((sum, amount) => sum + amount, 0)),
        subsidies: this.subsidies,
        recipients: summaries.filter((summary) => summary[3] > 0).length,
      },
    ];

    yield* searchFiles(summaries.toSorted(largestFirst));
  }

  private summarize(tallies: Map<string, Tally>): RecipientSummary[] {
    return [...tallies]
      .map(([nif, { amount, subsidies }]): RecipientSummary => {
        const name = this.recipients.get(nif)?.name ?? nif;
        return [nif, name, cents(amount), subsidies, kindOf(name)];
      })
      .toSorted(largestFirst);
  }
}

/** Every recipient under each word of its name; `summaries` come largest first, so a crowded file keeps the largest. */
function* searchFiles(summaries: RecipientSummary[]): Generator<[string, SearchShard]> {
  const short = byPrefix(summaries, SHORT_PREFIX, () => true);
  const crowded = new Set([...short].filter(([, entries]) => entries.length > SHORT_SHARD).map(([prefix]) => prefix));
  const long = byPrefix(summaries, LONG_PREFIX, (word) => word.length >= LONG_PREFIX && crowded.has(word.slice(0, SHORT_PREFIX)));
  for (const [entries, limit] of [
    [short, SHORT_SHARD],
    [long, LONG_SHARD],
  ] as const) {
    for (const [prefix, recipients] of entries) yield [searchPath(prefix), { cut: recipients.length > limit, recipients: recipients.slice(0, limit) }];
  }
}

function byPrefix(summaries: RecipientSummary[], length: number, wanted: (word: string) => boolean): Map<string, RecipientSummary[]> {
  const shards = new Map<string, RecipientSummary[]>();
  for (const summary of summaries) {
    for (const prefix of new Set(
      words(summary[1])
        .filter(wanted)
        .map((word) => word.slice(0, length)),
    )) {
      const shard = shards.get(prefix);
      if (shard) shard.push(summary);
      else shards.set(prefix, [summary]);
    }
  }
  return shards;
}
