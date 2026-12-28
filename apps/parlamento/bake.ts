import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { type Baked, type Choice, PARTIES, type Person, type Split, type Vote } from "./src/data.ts";

/** Reads Parliament's votes, initiatives and attendance from open-data.pt and writes public/votes.json. */

const API = process.env["OPEN_DATA_API"] ?? "https://open-data.pt/api";

interface Entry {
  group: string;
  deputy?: string;
  count?: number;
}
interface VoteRow {
  id: string;
  initiative_id: string;
  phase: string;
  date: string;
  body: string;
  result: string;
  in_favour: Entry[];
  against: Entry[];
  abstention: Entry[];
  absent: Entry[];
  description: string | null;
}
interface InitiativeRow {
  id: string;
  number: string;
  session: string;
  type: string;
  title: string;
  author_groups: string[];
  author_type: { name: string } | null;
}
interface AttendanceRow {
  date: string;
  member: string;
  group: string;
  attendance_code: string;
}
interface MandateRow {
  parliamentary_name: string;
  constituency: string;
}

const read = async <Row>(slug: string): Promise<Row[]> => {
  const response = await fetch(`${API}/products/${slug}/records/all`);
  if (!response.ok) throw new Error(`${slug}: ${response.status}`);
  // SAFETY: the product's published schema; the fields named above are all this reads.
  return ((await response.json()) as { data: Row[] }).data;
};

const tidy = (text: string): string => text.replaceAll(/\s+/g, " ").trim();

const votes = await read<VoteRow>("parliament-initiatives-xvii-votes");
const initiatives = await read<InitiativeRow>("parliament-initiatives-xvii-initiatives");
const attendance = await read<AttendanceRow>("parliament-committees-xvii-plenary-attendance");
const mandates = await read<MandateRow>("parliament-members-xvii-mandates");

const partyIndex = new Map<string, number>(PARTIES.map((party, index) => [party.id, index]));
const constituencies = new Map(mandates.map((row) => [row.parliamentary_name, row.constituency]));

const people = new Map<string, Person>();
for (const row of attendance.toSorted((a, b) => a.date.localeCompare(b.date))) {
  const party = partyIndex.get(row.group);
  const known = people.get(row.member);
  if (party === undefined) {
    if (known && !known.independentSince) known.independentSince = row.date;
  } else if (!known) {
    people.set(row.member, { name: row.member, party, constituency: constituencies.get(row.member) ?? "" });
  }
}
const names = [...people.keys()].toSorted((a, b) => a.localeCompare(b, "pt"));
const personIndex = new Map(names.map((name, index) => [name, index]));

const dates = [...new Set(attendance.map((row) => row.date))].toSorted();
const rolls = new Map(dates.map((date) => [date, names.map(() => ".")]));
for (const row of attendance) {
  const at = personIndex.get(row.member);
  const roll = rolls.get(row.date);
  if (at !== undefined && roll) roll[at] = row.attendance_code === "PR" ? "P" : "0";
}

const SIDES: [keyof Pick<VoteRow, "in_favour" | "against" | "abstention">, Choice][] = [
  ["in_favour", "F"],
  ["against", "C"],
  ["abstention", "A"],
];

interface Stand {
  positions: string;
  splits: Split[];
}

const stand = (row: VoteRow): Stand => {
  const positions = PARTIES.map(() => "-");
  const weight = PARTIES.map(() => 0);
  const partial: { party: number; entry: Entry; choice: Choice }[] = [];
  for (const [side, choice] of SIDES) {
    for (const entry of row[side]) {
      const party = partyIndex.get(entry.group);
      if (party === undefined) continue;
      if (entry.deputy === undefined && entry.count === undefined) {
        positions[party] = choice;
        weight[party] = Infinity;
      } else partial.push({ party, entry, choice });
    }
  }
  for (const entry of row.absent) {
    const party = partyIndex.get(entry.group);
    if (party !== undefined && positions[party] === "-") positions[party] = "X";
  }
  // A group recorded only by head counts stands where most of it stood.
  for (const { party, entry, choice } of partial) {
    if (entry.count !== undefined && entry.count > (weight[party] ?? 0)) {
      positions[party] = choice;
      weight[party] = entry.count;
    }
  }
  const splits = partial.flatMap(({ party, entry, choice }): Split[] => {
    const person = entry.deputy === undefined ? undefined : personIndex.get(entry.deputy);
    if (person !== undefined) return [[party, { person }, choice]];
    return entry.count !== undefined && positions[party] !== choice ? [[party, { count: entry.count }, choice]] : [];
  });
  return { positions: positions.every((at) => at === "-") ? "" : positions.join(""), splits };
};

const plenary = votes.filter((row) => row.body === "plenary").toSorted((a, b) => a.date.localeCompare(b.date));
const used = new Set(plenary.map((row) => row.initiative_id));
const kept = initiatives.filter((row) => used.has(row.id));
const initiativeIndex = new Map(kept.map((row, index) => [row.id, index]));

const baked: Baked = {
  people: names.flatMap((name) => people.get(name) ?? []),
  sittings: dates.map((date) => ({ date, roll: rolls.get(date)?.join("") ?? "" })),
  initiatives: kept.map((row) => ({
    number: row.number,
    session: row.session,
    type: row.type,
    title: tidy(row.title),
    authors: row.author_groups.length > 0 ? row.author_groups.join(", ") : (row.author_type?.name ?? ""),
  })),
  votes: plenary.flatMap((row) => {
    const initiative = initiativeIndex.get(row.initiative_id);
    if (initiative === undefined) return [];
    const { positions, splits } = stand(row);
    const vote: Vote = {
      id: row.id,
      sitting: dates.indexOf(row.date),
      phase: row.phase,
      result: row.result,
      initiative,
      positions,
    };
    if (row.description) vote.description = tidy(row.description);
    if (splits.length > 0) vote.splits = splits;
    return [vote];
  }),
};

const folder = resolve(import.meta.dirname, "public");
mkdirSync(folder, { recursive: true });
const text = JSON.stringify(baked);
writeFileSync(resolve(folder, "votes.json"), text);
console.log(`${baked.votes.length} votes, ${baked.people.length} people, ${baked.sittings.length} sittings, ${text.length} bytes`);
