/** Chooses the day: which places, in what order and at what hours. Hours are minutes since midnight. */
import type { Kind, Place, Stop, Town } from "./places.ts";
import type { Random } from "./random.ts";
import { distance, type Drive } from "./roads.ts";

export type Mood = "all" | "sea" | "walk" | "bike" | "past" | "rest";

/** What a day is made from. */
export interface Wish {
  places: readonly Place[];
  home: Town;
  drive: Drive;
  /** How long the person will drive to any one place, in minutes. */
  limit: number;
  mood: Mood;
  /** The earliest they leave. */
  start: number;
  /** Sunset. */
  set: number;
  /** Whether it is warm enough to stay at the beach. */
  warm: boolean;
  rain: boolean;
  monday: boolean;
  random: Random;
  /** Places already shown, to be left for later. */
  avoid: ReadonlySet<Place>;
}

export interface Visit {
  p: Place;
  arrive: number;
  leave: number;
  /** Minutes there, lunch apart. */
  visit: number;
  /** Minutes by car to get there. */
  drive: number;
  /** When lunch starts, if it is had here. */
  lunch: number | null;
}

export interface Schedule {
  stops: Visit[];
  start: number;
  /** Back home. */
  end: number;
  /** Minutes by car of the way home, and of the whole day. */
  back: number;
  total: number;
  /** How far the hours are from good ones. */
  bad: number;
}

const LUNCH = 60;
const NOON = 12 * 60 + 15;
const SEA: readonly Kind[] = ["p", "s"];
/** Where the day may end with the sunset. */
const DUSK: readonly Kind[] = ["p", "s", "r"];
const OPEN_AIR: readonly Kind[] = ["w", "b", "r", "p", "s"];
const SHELTERED: readonly Kind[] = ["m", "u", "f", "t"];
const ANY: readonly Kind[] = ["a", "m", "f", "u", "p", "r", "w", "b", "t", "s"];

/** What each wish asks for, in the order of the day. */
const MOODS = {
  all: [["w", "b"], ["a", "u"], ["m", "t", "f"], SEA],
  sea: [["p"], ["s"], ["m", "a", "u"], SEA],
  walk: [["w"], ["a", "u"], ["w"], SEA],
  bike: [["b"], ["a", "u", "f"], ["b", "r"], SEA],
  past: [["u", "f"], ["m"], ["a", "f"], ["u", "a"]],
  rest: [["t"], ["a", "f"], ["r", "p"], SEA],
} satisfies Record<Mood, readonly (readonly Kind[])[]>;
/** Minutes in a place, and how many more it can take when the day has them to spare. Routes go by their length and beaches by the season. */
const STAYS = {
  a: [60, 30],
  m: [75, 15],
  u: [90, 30],
  f: [25, 0],
  t: [120, 30],
  s: [120, 30],
} satisfies Record<Exclude<Kind, "w" | "b" | "p" | "r">, readonly [stay: number, more: number]>;

const upToFive = (minutes: number): number => Math.ceil(minutes / 5 - 1e-6) * 5;

/** Minutes a stop takes, with 5 to park. Walks go at 4 km/h and rides at 13, and both rest a little. */
export function stay(p: Place, warm: boolean): number {
  const there = (p.km ?? 0) * (p.loop ? 1 : 2);
  if (p.k === "w") return upToFive(5 + (there / 4) * 66 + 10);
  if (p.k === "b") return upToFive(5 + (there / 13) * 66 + 10);
  if (p.k === "p" || p.k === "r") return upToFive(5 + (warm ? 120 : 45));
  return upToFive(5 + STAYS[p.k][0]);
}
function slack(p: Place, warm: boolean): number {
  if (p.k === "w" || p.k === "b") return 0;
  if (p.k === "p" || p.k === "r") return warm ? 90 : 20;
  return STAYS[p.k][1];
}

const orders = <T>(list: readonly T[]): T[][] =>
  list.length < 2 ? [[...list]] : list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest]));

/** The hours of these stops in this order. `late` puts off the start, and `ease`, from 0 to 1, stretches the stops. */
export function schedule(wish: Wish, places: readonly Place[], late = 0, ease = 0): Schedule {
  const start = wish.start + late,
    set = upToFive(wish.set),
    stops: Visit[] = [];
  let t = start,
    at: Stop = wish.home,
    eaten = false,
    total = 0,
    bad = 0;
  places.forEach((p, i) => {
    const drive = wish.drive(at, p),
      last = i === places.length - 1;
    t += drive;
    total += drive;
    const arrive = t;
    let lunch: number | null = null,
      visit = stay(p, wish.warm) + upToFive(slack(p, wish.warm) * ease);
    // Lunch is before the visit or after it, never in the middle.
    if (!eaten && arrive >= NOON) {
      lunch = arrive;
      t += LUNCH;
    }
    const from = t;
    t += visit;
    if (!eaten && lunch === null && t >= NOON) {
      lunch = t;
      t += LUNCH;
    }
    if (last && DUSK.includes(p.k)) {
      // They stay until the sun is down, and never by the sea in the dark.
      const end = set + 10,
        room = end - from;
      if (lunch === null || lunch === arrive) {
        bad += Math.max(0, room - visit - 30) * 1.2 + Math.max(0, (p.k === "s" ? 90 : 55) - room) * 6;
        t = Math.max(from + 30, end);
        visit = t - from;
      } else bad += 200;
    } else if (OPEN_AIR.includes(p.k)) bad += Math.max(0, from + visit - set + 15) * 5;
    // Museums and churches keep hours, about ten to half past five.
    if (p.k === "m" || p.k === "u" || p.k === "f") bad += Math.max(0, 600 - from) * 3 + Math.max(0, from + visit - 1050) * 4;
    if (p.k === "t") bad += Math.max(0, from + visit - 1140) * 4;
    if (lunch !== null) {
      eaten = true;
      bad += Math.max(0, lunch - 855) * 2 + (p.k === "w" || p.k === "b" ? 15 : 0);
    }
    stops.push({ p, arrive, leave: t, visit, drive, lunch });
    at = p;
  });
  const back = wish.drive(at, wish.home);
  return { stops, start, end: t + back, back, total: total + back, bad: bad + late * 0.15 + ease * 4 };
}

function cost(day: Schedule): number {
  const last = day.stops.at(-1)?.leave ?? 0;
  return day.total + day.bad + Math.max(0, day.total - 150) * 1.5 + Math.max(0, 960 - last) * 0.9;
}

interface Choice {
  day: Schedule;
  cost: number;
}
const cheaper = (a: Choice, b: Choice): Choice => (b.cost < a.cost ? b : a);

/** The best hours for these stops in this order. */
function fit(wish: Wish, places: readonly Place[]): Choice {
  return [0, 30, 60]
    .flatMap((late) => [0, 0.5, 1].map((ease) => schedule(wish, places, late, ease)))
    .map((day) => ({ day, cost: cost(day) }))
    .reduce(cheaper);
}

/** The hours of a day whose stops are already chosen. */
export const arrange = (wish: Wish, places: readonly Place[]): Schedule => fit(wish, places).day;

/** A day out, or null where there is nothing that near. */
export function plan(wish: Wish): Schedule | null {
  const { home, limit, mood, random, avoid } = wish,
    near = Map.groupBy(
      wish.places.filter((p) => p.i === home.i && wish.drive(home, p) <= limit),
      (p) => p.k,
    ),
    pick = (kinds: readonly Kind[]): Place | undefined => {
      const lists = kinds.map((k) => near.get(k)).filter((list) => list !== undefined),
        list = lists[Math.floor(random() * lists.length)];
      return list?.[Math.floor(random() * list.length)];
    },
    bySea = MOODS[mood].at(-1) === SEA && SEA.some((k) => near.has(k)),
    tries: { places: Place[]; extra: number; cost: number }[] = [];

  for (let n = 0; n < 1600; n++) {
    const wanted = wish.set - wish.start > 560 || random() >= 0.72 ? 4 : 3,
      slots: (readonly Kind[])[] = [...MOODS[mood]];
    while (slots.length > wanted) slots.splice(1 + Math.floor(random() * (slots.length - 2)), 1);
    const got: Place[] = [];
    let extra = 0;
    slots.forEach((kinds, i) => {
      const last = i === slots.length - 1;
      let p = pick(wish.rain && !last && kinds.every((k) => OPEN_AIR.includes(k)) ? SHELTERED : kinds);
      if (p === undefined) {
        p = (last ? pick(["r", "a", "u"]) : undefined) ?? pick(ANY);
        extra += 25;
      }
      if (p !== undefined && !got.some((g) => g.n === p.n || (g.k === p.k && distance(g, p) < 0.3))) got.push(p);
    });
    const last = got.pop();
    if (last === undefined || got.length === 0) continue;
    const all = [...got, last];
    for (const p of all) extra += (avoid.has(p) ? 90 : 0) + (wish.monday && p.k === "m" ? 45 : 0) + (p.part ? 14 : 0) + (p.approx ? 5 : 0);
    extra += (4 - all.length) * 14 + random() * 40;
    if (new Set(all.map((p) => p.k)).size < all.length) extra += 12;
    if (bySea && !SEA.includes(last.k)) extra += 60;
    const best = orders(got)
      .map((order) => schedule(wish, [...order, last]))
      .map((day) => ({ day, cost: cost(day) }))
      .reduce(cheaper);
    tries.push({ places: best.day.stops.map((stop) => stop.p), extra, cost: best.cost + extra });
  }

  // Only the best are tried with a later start and longer stops.
  let chosen: Choice | null = null;
  for (const { places, extra } of tries.toSorted((a, b) => a.cost - b.cost).slice(0, 150)) {
    for (const order of orders(places.slice(0, -1))) {
      const { day, cost: hours } = fit(wish, [...order, ...places.slice(-1)]);
      if (chosen === null || hours + extra < chosen.cost) chosen = { day, cost: hours + extra };
    }
  }
  return chosen?.day ?? null;
}

const ALIKE: readonly (readonly Kind[])[] = [
  ["p", "s", "r"],
  ["w", "b"],
  ["a", "u", "f", "m", "t"],
];

/** The same day with another place at `index`, of the same sort where there is one. */
export function swap(wish: Wish, day: Schedule, index: number): Schedule | null {
  const now = day.stops.map((stop) => stop.p),
    old = now[index];
  if (old === undefined) return null;
  const alike = ALIKE.find((kinds) => kinds.includes(old.k)) ?? ANY;
  for (const kinds of [alike, ANY]) {
    let chosen: Choice | null = null;
    for (const p of wish.places) {
      if (p.i !== wish.home.i || !kinds.includes(p.k) || p.n === old.n || now.includes(p) || wish.drive(wish.home, p) > wish.limit) continue;
      const { day: other, cost: hours } = fit(wish, now.with(index, p)),
        total = hours + (wish.avoid.has(p) ? 120 : 0) + (p.part ? 14 : 0) + (p.k === old.k ? 0 : 12) + wish.random() * 40;
      if (chosen === null || total < chosen.cost) chosen = { day: other, cost: total };
    }
    if (chosen !== null) return chosen.day;
  }
  return null;
}
