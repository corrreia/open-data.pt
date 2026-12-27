import {
  cents,
  type Contracts,
  contractsWon,
  type Grantor,
  type GrantorRecipients,
  grantorPath,
  GUARANTEE_FUND,
  type Home,
  LONG_PREFIX,
  plain,
  type ProcurementEntity,
  type RecipientSummary,
  type SearchShard,
  searchPath,
  SHORT_PREFIX,
  type Source,
  type Subsidy,
  words,
  type YearAmounts,
} from "./format.ts";
import { kindOf } from "./kind.ts";

/** Recipients of each kind listed on a grantor's page. */
const LISTED_PER_KIND = 600;
/** Entries in a file for three letters, and in one for five: enough for a name and one more word to find it. */
const SHORT_SHARD = 2_500;
const LONG_SHARD = 6_000;

interface Tally {
  amount: number;
  subsidies: number;
}

function add(tallies: Map<string, Tally>, key: string, amount: number): void {
  const tally = tallies.get(key);
  if (tally) {
    tally.amount += amount;
    tally.subsidies += 1;
  } else tallies.set(key, { amount, subsidies: 1 });
}

/** Subsidies come before contracts: those who only won contracts follow everyone who was given something. */
const largestFirst = (a: RecipientSummary, b: RecipientSummary): number => b[2] - a[2] || (b[5]?.[1] ?? 0) - (a[5]?.[1] ?? 0) || a[1].localeCompare(b[1], "pt");

/** Collects the lists year by year, oldest first, and writes them out as the files the pages read. */
export class Compiler {
  private readonly recipients = new Map<string, Tally & { name: string; contracts?: Contracts }>();
  private readonly grantors = new Map<string, Grantor>();
  private readonly given = new Map<string, Map<string, Tally>>();
  private readonly byYear: YearAmounts = {};
  private subsidies = 0;

  addYear(year: number, rows: Iterable<Subsidy>): void {
    for (const row of rows) this.add(year, row);
  }

  /** IMPIC's register, after the lists: whoever won contracts can be found too, under the name the lists give if they do. */
  addRegister(entities: Iterable<ProcurementEntity>): void {
    for (const entity of entities) {
      const contracts = contractsWon(entity);
      if (!contracts) continue;
      const recipient = this.recipients.get(entity.nifEntidade);
      if (recipient) recipient.contracts = contracts;
      else this.recipients.set(entity.nifEntidade, { name: entity.desigEntidade.trim(), amount: 0, subsidies: 0, contracts });
    }
  }

  private add(year: number, row: Subsidy): void {
    const name = row.recipient.trim();
    let recipient = this.recipients.get(row.recipientTaxId);
    if (!recipient) {
      recipient = { name, amount: 0, subsidies: 0 };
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

    if (grantor.guarantees) return;
    recipient.amount += row.amount;
    recipient.subsidies += 1;
    this.byYear[year] = (this.byYear[year] ?? 0) + row.amount;
    this.subsidies += 1;
  }

  *files(sources: Source[], bakedAt: string): Generator<[path: string, content: Home | Grantor[] | GrantorRecipients | SearchShard]> {
    const summaries = [...this.recipients].map(([nif, { name, amount, subsidies, contracts }]): RecipientSummary => {
      const summary: RecipientSummary = [nif, name, cents(amount), subsidies, kindOf(name)];
      if (contracts) summary.push(contracts);
      return summary;
    });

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
