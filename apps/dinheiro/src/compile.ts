import type { RegisterDigest, SubsidyDigest } from "./digest.ts";
import {
  cents,
  type Contracts,
  councilPath,
  type CouncilThemes,
  type Grantor,
  type GrantorRecipients,
  grantorPath,
  GUARANTEE_FUND,
  type Home,
  isCouncil,
  LONG_PREFIX,
  type RecipientSummary,
  type SearchShard,
  searchPath,
  SHORT_PREFIX,
  type Source,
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

/** Subsidies come before contracts: those who only won contracts follow everyone who was given something. */
const largestFirst = (a: RecipientSummary, b: RecipientSummary): number => b[2] - a[2] || (b[5]?.[1] ?? 0) - (a[5]?.[1] ?? 0) || a[1].localeCompare(b[1], "pt");

/** Collects the lists year by year, oldest first, and writes them out as the files the pages read. */
export class Compiler {
  private readonly recipients = new Map<string, Tally & { name: string; contracts?: Contracts }>();
  private readonly grantors = new Map<string, Grantor>();
  private readonly given = new Map<string, Map<string, Tally>>();
  private readonly councils = new Map<string, CouncilThemes["years"]>();
  private readonly byYear: YearAmounts = {};
  private subsidies = 0;

  addYear(year: number, digest: SubsidyDigest): void {
    for (const [nif, name] of digest.recipients) {
      const recipient = this.recipients.get(nif);
      // Names are typed again every year: the latest one stands.
      if (recipient) recipient.name = name;
      else this.recipients.set(nif, { name, amount: 0, subsidies: 0 });
    }
    for (const { nif, name, given, themes } of digest.grantors) {
      let grantor = this.grantors.get(nif);
      if (!grantor) {
        grantor = { nif, name, total: 0, associations: 0, subsidies: 0, recipients: 0, byYear: {} };
        if (nif === GUARANTEE_FUND) grantor.guarantees = true;
        this.grantors.set(nif, grantor);
        this.given.set(nif, new Map());
      }
      grantor.name = name;
      if (isCouncil(name)) grantor.municipality = true;
      for (const [recipient, amount, subsidies] of given) this.add(year, grantor, recipient, amount, subsidies);
      if (themes) this.addThemes(year, nif, themes);
    }
  }

  private addThemes(year: number, nif: string, themes: NonNullable<SubsidyDigest["grantors"][number]["themes"]>): void {
    const years = this.councils.get(nif) ?? {};
    this.councils.set(nif, years);
    const given = (years[year] ??= {});
    for (const [theme, recipient, amount, subsidies] of themes) (given[theme] ??= []).push([recipient, cents(amount), subsidies]);
    for (const recipients of Object.values(given)) recipients.sort((a, b) => b[1] - a[1]);
  }

  /** IMPIC's register, after the lists: whoever won contracts can be found too, under the name the lists give if they do. */
  addRegister(digest: RegisterDigest): void {
    for (const [nif, name, contracts] of digest) {
      const recipient = this.recipients.get(nif);
      if (recipient) recipient.contracts = contracts;
      else this.recipients.set(nif, { name, amount: 0, subsidies: 0, contracts });
    }
  }

  private add(year: number, grantor: Grantor, nif: string, amount: number, subsidies: number): void {
    grantor.total += amount;
    grantor.subsidies += subsidies;
    grantor.byYear[year] = (grantor.byYear[year] ?? 0) + amount;
    const tallies = this.given.get(grantor.nif);
    const tally = tallies?.get(nif);
    if (tally) {
      tally.amount += amount;
      tally.subsidies += subsidies;
    } else tallies?.set(nif, { amount, subsidies });

    if (grantor.guarantees) return;
    const recipient = this.recipients.get(nif);
    if (recipient) {
      recipient.amount += amount;
      recipient.subsidies += subsidies;
    }
    this.byYear[year] = (this.byYear[year] ?? 0) + amount;
    this.subsidies += subsidies;
  }

  *files(sources: Source[], bakedAt: string): Generator<[path: string, content: Home | Grantor[] | GrantorRecipients | CouncilThemes | SearchShard]> {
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
    for (const [nif, years] of this.councils) {
      const recipients = Object.values(years).flatMap((themes) => Object.values(themes).flatMap((given) => given.map(([recipient]) => recipient)));
      yield [councilPath(nif), { names: Object.fromEntries([...new Set(recipients)].map((recipient) => [recipient, this.recipients.get(recipient)?.name ?? recipient])), years }];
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
