/** What bake.ts writes and the page reads: every plenary vote of the legislature, compact enough to send whole. */

/** The groups as they sit, from the left of the hemicycle to its right, seen from the President's chair. */
export const PARTIES = [
  { id: "BE", name: "Bloco de Esquerda", colour: "#8f1d3f" },
  { id: "PCP", name: "Partido Comunista Português", colour: "#d3231f" },
  { id: "L", name: "Livre", colour: "#9ccb3b" },
  { id: "PAN", name: "Pessoas-Animais-Natureza", colour: "#12827c" },
  { id: "JPP", name: "Juntos pelo Povo", colour: "#3fae6b" },
  { id: "PS", name: "Partido Socialista", colour: "#f0719b" },
  { id: "PSD", name: "Partido Social Democrata", colour: "#f58220" },
  { id: "IL", name: "Iniciativa Liberal", colour: "#2bb5e8" },
  { id: "CDS-PP", name: "CDS – Partido Popular", colour: "#2a6fd0" },
  { id: "CH", name: "Chega", colour: "#26306b" },
] as const;

export const SEATS = 230;

/** In favour, against, abstained. */
export type Choice = "F" | "C" | "A";
/** What the record says of a group: a choice, absent (X), or nothing (-). */
export type Position = Choice | "X" | "-";

/** Someone, or a number of people the record does not name, who voted apart from their group. */
export type Split = [party: number, who: { person: number } | { count: number }, choice: Choice];

export interface Person {
  name: string;
  party: number;
  constituency: string;
  /** The day they left their group, when they did. */
  independentSince?: string;
}

export interface Initiative {
  number: string;
  session: string;
  type: string;
  title: string;
  authors: string;
}

export interface Vote {
  id: string;
  sitting: number;
  phase: string;
  result: string;
  initiative: number;
  /** One Position per group, in the order of PARTIES; empty when it was unanimous and no group is named. */
  positions: string;
  description?: string;
  splits?: Split[];
}

export interface Sitting {
  date: string;
  /** One character per person: P recorded present, 0 not recorded present, . not a sitting member that day. */
  roll: string;
}

export interface Baked {
  people: Person[];
  sittings: Sitting[];
  initiatives: Initiative[];
  votes: Vote[];
}

const CHOICES: ReadonlySet<string> = new Set(["F", "C", "A"]);
export const isChoice = (value: string | undefined): value is Choice => value !== undefined && CHOICES.has(value);

/** Where a group stood; everyone was in favour of what passed unanimously. */
export const positionOf = (vote: Vote, party: number): Position => {
  if (vote.positions === "") return "F";
  const at = vote.positions[party];
  if (at === "X") return "X";
  return isChoice(at) ? at : "-";
};

/** Who sits in each of the 230 seats that day: whoever holds the seat now if they were in, else a colleague of theirs. */
export const rosterOf = (data: Baked, base: readonly number[], sitting: Sitting): number[] => {
  const spare: number[][] = PARTIES.map(() => []);
  const holders = new Set(base);
  data.people.forEach((person, index) => {
    if (sitting.roll[index] !== "." && !holders.has(index)) spare[person.party]?.push(index);
  });
  return base.map((holder) => {
    if (sitting.roll[holder] !== ".") return holder;
    const party = data.people[holder]?.party ?? 0;
    return spare[party]?.shift() ?? holder;
  });
};

/** The seats as they are held at the latest sitting, group by group from left to right. */
export const baseRoster = (data: Baked): number[] => {
  const latest = data.sittings.at(-1);
  if (!latest) return [];
  return PARTIES.flatMap((_, party) => data.people.flatMap((person, index) => (person.party === party && latest.roll[index] !== "." ? [index] : [])));
};

/** What each seat voted: its group's position, or the holder's own when the record names them apart. */
export const ballotOf = (data: Baked, vote: Vote, roster: readonly number[]): Position[] => {
  const apart = new Map<number, Choice>();
  for (const [, who, choice] of vote.splits ?? []) if ("person" in who) apart.set(who.person, choice);
  return roster.map((index) => apart.get(index) ?? positionOf(vote, data.people[index]?.party ?? 0));
};

export interface Count {
  F: number;
  C: number;
  A: number;
}

/** Seats on each side, counted as Parliament counts them: a group weighs all its seats, less whoever voted apart. */
export const countOf = (vote: Vote, seats: readonly number[]): Count => {
  const count: Count = { F: 0, C: 0, A: 0 };
  PARTIES.forEach((_, party) => {
    const position = positionOf(vote, party);
    if (isChoice(position)) count[position] += seats[party] ?? 0;
  });
  for (const [party, who, choice] of vote.splits ?? []) {
    const size = "count" in who ? who.count : 1;
    const position = positionOf(vote, party);
    if (isChoice(position)) count[position] -= size;
    count[choice] += size;
  }
  return count;
};

export interface Agreement {
  same: number;
  of: number;
}

/** How often two groups took the same side, over the votes where both took one and not everybody agreed. */
export const agreementBetween = (votes: readonly Vote[], one: number, other: number): Agreement => {
  let same = 0;
  let of = 0;
  for (const vote of votes) {
    if (vote.positions === "") continue;
    const a = positionOf(vote, one);
    const b = positionOf(vote, other);
    if (!isChoice(a) || !isChoice(b)) continue;
    of += 1;
    if (a === b) same += 1;
  }
  return { same, of };
};

/** How often each group voted as you did. */
export const agreementWithYou = (votes: readonly Vote[], answers: Readonly<Record<string, Choice>>): Agreement[] =>
  PARTIES.map((_, party) => {
    let same = 0;
    let of = 0;
    for (const vote of votes) {
      const mine = answers[vote.id];
      const theirs = positionOf(vote, party);
      if (mine === undefined || !isChoice(theirs)) continue;
      of += 1;
      if (mine === theirs) same += 1;
    }
    return { same, of };
  });

export const load = async (): Promise<Baked> => {
  const inline = document.querySelector("#baked")?.textContent;
  if (inline) {
    // SAFETY: the file bake.ts writes with this very type, put in the page.
    return JSON.parse(inline) as Baked;
  }
  const response = await fetch("/votes.json");
  if (!response.ok) throw new Error(`votes.json: ${response.status}`);
  // SAFETY: the file bake.ts writes with this very type.
  return (await response.json()) as Baked;
};
