import "@fontsource/caprasimo/400.css";
import "@fontsource-variable/onest";
import "./styles.css";
import { dayFrom, DAYS, isoDay, MOOD_NAMES, type Range, RANGES, readStops, readTrip, type Trip, writeTrip } from "./address.ts";
import { clock, length, minutesIn } from "./clock.ts";
import { arrange, plan, type Schedule, swap, type Visit, type Wish } from "./day.ts";
import { icon, make, part } from "./dom.ts";
import { type CityForecast, nearest, readCities, readSea, type SeaForecast } from "./forecast.ts";
import { ICONS } from "./icons.ts";
import { LANGUAGE, otherHost } from "./language.ts";
import { drawMap, HUES, townAt } from "./map.ts";
import { type Group, MESSAGES } from "./messages.ts";
import type { Place, Places, Town } from "./places.ts";
import { Planet, type View } from "./planet/planet.ts";
import type { Zone } from "./planet/terrain.ts";
import { seeded } from "./random.ts";
import { driveOn } from "./roads.ts";
import { sunTimes } from "./sun.ts";

/** A day out and what was known of it when it was made. */
interface Day extends Schedule {
  home: Town;
  date: Date;
  /** Sunrise and sunset. */
  rise: number;
  set: number;
  weather: CityForecast | null;
  rain: boolean;
}

const words = MESSAGES[LANGUAGE];
const locale = LANGUAGE === "pt" ? "pt-PT" : "en-GB";
const DIRECTIONS = "https://www.google.com/maps/dir/?api=1&travelmode=driving";
const KEPT = "passeios.trip";
const START = 9 * 60 + 30;
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;

const world = part("world", HTMLCanvasElement);
const say = part("say", HTMLHeadingElement);
const card = part("card", HTMLElement);
const line = part("stops", HTMLOListElement);
const foot = part("foot", HTMLElement);
const againButton = part("again", HTMLButtonElement);
const languageLink = part("lang", HTMLAnchorElement);
const boot = part("boot", HTMLDivElement);
const picker = part("pick", HTMLDialogElement);
const search = part("q", HTMLInputElement);
const closeButton = part("close", HTMLButtonElement);
const hits = part("hits", HTMLUListElement);
const map = part("map", HTMLCanvasElement);
const legend = part("key", HTMLDivElement);

const number = (value: number | string): string => Number(value).toLocaleString(locale, { maximumFractionDigits: 1 });
const fold = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

async function fetchOwn(path: string): Promise<Response> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response;
}

/** The table is gzipped in the file itself: Cloudflare compresses text on its way, not this. */
async function unpack(response: Response): Promise<Uint8Array> {
  const bytes = (await response.blob()).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(bytes).arrayBuffer());
}

const [data, table, cities, sea] = await Promise.all([
  // SAFETY: `bake/` writes this file with this type.
  fetchOwn("/data/places.json").then((response) => response.json() as Promise<Places>),
  fetchOwn("/data/drives.bin").then(unpack),
  readCities(),
  readSea(),
]);
const drive = driveOn(table);

// An island with nothing to visit in the data cannot be left from.
const towns = data.towns.filter((town) => data.places.filter((p) => p.i === town.i).length > 1);

function kept(): URLSearchParams {
  try {
    return new URLSearchParams(localStorage.getItem(KEPT) ?? "");
  } catch {
    return new URLSearchParams();
  }
}
function keep(query: string): void {
  try {
    localStorage.setItem(KEPT, query);
  } catch {
    // A browser that remembers nothing starts from Lisbon next time.
  }
}

const today = new Date();
const asked = new URLSearchParams(location.search);
// After eleven there is not enough of today left.
const usual: Trip = { town: "Lisboa", range: 60, mood: "all", day: today.getHours() >= 11 ? 1 : 0 };
const trip: Trip = readTrip(asked, { ...readTrip(kept(), usual, towns, today), day: usual.day }, towns, today);

let seed = Math.floor(Date.now() / 1000);
let seen = new Set<Place>();

function homeOf(name: string): Town {
  const town = towns.find((t) => t.n === name) ?? towns[0];
  if (town === undefined) throw new Error("no towns");
  return town;
}

interface Asked {
  wish: Wish;
  date: Date;
  rise: number;
  weather: CityForecast | null;
}
/** The wish as it is now, and the sky of that day. */
function wishNow(): Asked {
  const home = homeOf(trip.town),
    date = dayFrom(today, trip.day),
    sun = sunTimes(date, home.a, home.o),
    month = date.getMonth(),
    weather = nearest(cities, home, date);
  seed = (seed * 16807 + 11) % 2147483647;
  const wish: Wish = {
    places: data.places,
    home,
    drive,
    limit: trip.range,
    mood: trip.mood,
    start: START,
    set: minutesIn(home, sun.set),
    warm: month > 4 && month < 9,
    rain: Number(weather?.precipitationProbability ?? 0) >= 60,
    monday: date.getDay() === 1,
    random: seeded(seed),
    avoid: seen,
  };
  return { wish, date, rise: minutesIn(home, sun.rise), weather };
}

/** Makes a day with `choose`, or says there is none. */
function makeDay(choose: (wish: Wish) => Schedule | null): Day | null {
  const { wish, date, rise, weather } = wishNow(),
    made = choose(wish);
  if (made === null) return null;
  for (const stop of made.stops) seen.add(stop.p);
  if (seen.size > 60) seen = new Set([...seen].slice(-40));
  return { ...made, home: wish.home, date, rise, set: wish.set, weather, rain: wish.rain };
}

/** A new day. Where there is nothing so near, one a little further. */
function newDay(): Day | null {
  const near = makeDay(plan);
  if (near !== null) return near;
  for (const range of RANGES.filter((r) => r > trip.range)) {
    trip.range = range;
    const further = makeDay(plan);
    if (further !== null) return further;
  }
  return null;
}

/** The day the address names, or a new one. */
function firstDay(): Day {
  const named = readStops(asked, data.places, homeOf(trip.town)),
    day = named.length > 0 ? makeDay((wish) => arrange(wish, named)) : newDay();
  if (day !== null) return day;
  Object.assign(trip, usual);
  const lisbon = newDay();
  if (lisbon === null) throw new Error("no day can be made from Lisbon");
  return lisbon;
}

let day = firstDay();

const inSeason = (p: Place): boolean => {
  const now = isoDay(day.date).slice(5);
  return p.s0 !== undefined && p.s1 !== undefined && now >= p.s0.slice(5) && now <= p.s1.slice(5);
};
const seaAt = (p: Place): SeaForecast | null => (p.k === "p" || p.k === "s" ? nearest(sea, p, day.date) : null);

// The planet.

function startPlanet(): Planet {
  try {
    return new Planet(world);
  } catch (cause) {
    boot.textContent = words.noWebGl;
    throw new Error("no WebGL", { cause });
  }
}
const planet = startPlanet();

function build(): void {
  const zones: Zone[] = [{ k: "home" }];
  for (const { p } of day.stops) {
    const waves = seaAt(p);
    zones.push({ ...p, season: inSeason(p), wave: waves === null ? 1.4 : (Number(waves.waveHeightMin) + Number(waves.waveHeightMax)) / 2 });
  }
  planet.build(zones, seed, day.weather && { type: Number(day.weather.weatherTypeId), rain: Number(day.weather.precipitationProbability) });
}

/** Where the car is and where it is going, counted in stops. Home is 0 and home again is the last. */
let position = 0;
let target = 0;
const last = (): number => day.stops.length + 1;
const between = (value: number, room = 0): number => Math.min(last() + room, Math.max(-room, value));

// The words on it.

function choice<Value extends string | number>(value: Value, options: readonly (readonly [Value, string])[], label: string, choose: (value: Value) => void): HTMLElement {
  const select = make("select", { ariaLabel: label }, ...options.map(([each, text]) => make("option", { value: String(each), textContent: text, selected: each === value })));
  select.addEventListener("change", () => {
    const chosen = options[select.selectedIndex];
    if (chosen !== undefined) choose(chosen[0]);
  });
  return make("span", { className: "pick" }, options.find(([each]) => each === value)?.[1] ?? "", select);
}

function drawSentence(): void {
  const weekday = (days: number): string => {
      const name = new Intl.DateTimeFormat(locale, { weekday: "long" }).format(dayFrom(today, days));
      return name.charAt(0).toUpperCase() + name.slice(1);
    },
    dayName = (days: number): string => (days === 0 ? words.today : days === 1 ? words.tomorrow : weekday(days)),
    town = make("button", { type: "button", className: "pick", textContent: trip.town, onclick: openMap });
  say.replaceChildren(
    ...words.say(
      choice(
        trip.day,
        Array.from({ length: DAYS }, (_, days) => [days, dayName(days)] as const),
        words.chooseDay,
        (chosen) => change({ day: chosen }),
      ),
      // The comma never starts a line.
      make("span", { className: "tied" }, town, ","),
      choice<Range>(
        trip.range,
        RANGES.map((range) => [range, words.range[range]] as const),
        words.chooseRange,
        (chosen) => change({ range: chosen }),
      ),
      choice(
        trip.mood,
        MOOD_NAMES.map((mood) => [mood, words.mood[mood]] as const),
        words.chooseMood,
        (chosen) => change({ mood: chosen }),
      ),
      trip.town,
    ),
  );
}

type Fact = readonly [drawing: string, text: string];

function factsOf(stop: Visit, atSunset: boolean): Fact[] {
  const { p } = stop,
    facts: Fact[] = [],
    waves = seaAt(p);
  if ((p.k === "w" || p.k === "b") && p.km !== undefined) {
    facts.push([ICONS[p.k], (p.loop ? words.loop : words.there)(number(p.km))], [ICONS.clock, words.takes(length(stop.visit))]);
    if (p.part) facts.push([ICONS.info, words.part(number(p.part))]);
  }
  if (atSunset) facts.push([ICONS.sun, words.sunset(clock(day.set))]);
  if (waves !== null) {
    const water = words.water(number(Math.round(Number(waves.seaSurfaceTemperatureMax))));
    facts.push([ICONS.wave, `${words.wave(number(waves.waveHeightMin), number(waves.waveHeightMax))}, ${water.toLowerCase()}`]);
  }
  if (p.k === "p" || p.k === "r") {
    if (p.blue) facts.push([ICONS.flag, words.blue]);
    if (!inSeason(p)) facts.push([ICONS.info, words.off]);
    else if (p.acc) facts.push([ICONS.acc, words.acc]);
  }
  if (p.champ) facts.push([ICONS.flag, words.champ]);
  if (p.net !== undefined) facts.push([ICONS.a, words.net[p.net]]);
  if (p.spa) facts.push([ICONS.t, words.spa]);
  if (p.k === "m" || p.k === "u" || p.k === "f" || p.k === "t") facts.push([ICONS.clock, p.k === "m" && day.date.getDay() === 1 ? words.monday : words.hours]);
  if (p.approx) facts.push([ICONS.pin, words.approx]);
  const shown = facts.slice(0, stop.lunch === null ? 4 : 3);
  if (stop.lunch !== null) shown.push([ICONS.food, words.lunch(clock(stop.lunch))]);
  if (stop.drive > 0) shown.unshift([ICONS.car, words.drive(length(stop.drive))]);
  return shown;
}

/** A museum is placed at its town, so directions ask for it by name. */
const pointOf = (p: Place): string => (p.approx ? encodeURIComponent(`${p.n}, ${p.c}`) : `${p.a},${p.o}`);
function wholeDay(): string {
  const home = encodeURIComponent(`${day.home.n}, Portugal`);
  return `${DIRECTIONS}&origin=${home}&destination=${home}&waypoints=${day.stops.map((stop) => pointOf(stop.p)).join("%7C")}`;
}

const button = (className: string, drawing: string, text: string, onclick: () => void): HTMLButtonElement =>
  make("button", { type: "button", className, onclick }, icon(drawing), make("span", { textContent: text }));
const link = (className: string, drawing: string, text: string, href: string): HTMLAnchorElement =>
  make("a", { className, href, target: "_blank", rel: "noopener" }, icon(drawing), make("span", { textContent: text }));

function copyButton(): HTMLButtonElement {
  const copy = button("btn", ICONS.copy, words.copy, async () => {
    const label = copy.querySelector("span"),
      when = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(day.date),
      stops = day.stops.map(({ arrive, p }) => `${clock(arrive)}  ${p.n} (${words.kind[p.k].toLowerCase()}, ${p.c})`);
    if (label === null) return;
    try {
      await navigator.clipboard.writeText([`${when}: ${day.home.n}`, ...stops, location.href].join("\n"));
      label.textContent = words.copied;
      setTimeout(() => (label.textContent = words.copy), 1800);
    } catch {
      label.textContent = "—";
    }
  });
  return copy;
}

function drawCard(index: number): void {
  const fill = (kind: string, name: string, hour: string, small: string | null, facts: readonly Fact[], ...actions: HTMLElement[]): void =>
      card.replaceChildren(
        make(
          "div",
          { className: "top" },
          make("div", {}, make("p", { className: "kind", textContent: kind }), make("h2", { textContent: name })),
          make("div", { className: "clock" }, hour, small === null ? null : make("small", { textContent: small })),
        ),
        make("ul", { className: "facts" }, ...facts.map(([drawing, text]) => make("li", {}, icon(drawing), text))),
        make("div", { className: "acts" }, ...actions),
      ),
    home = day.home.n,
    stop = day.stops[index - 1];

  if (stop !== undefined) {
    const { p } = stop,
      actions: HTMLElement[] = [
        link("btn go", ICONS.pin, words.directions, `${DIRECTIONS}&destination=${pointOf(p)}`),
        button("btn", ICONS.swap, words.swap, () => {
          const other = makeDay((wish) => swap(wish, day, index - 1));
          if (other !== null) remake(other, index);
        }),
      ];
    if (p.u !== undefined) actions.push(link("btn", ICONS.info, words.more, p.u));
    fill(`${words.kind[p.k]} · ${p.c}`, p.n, clock(stop.arrive), words.until(clock(stop.leave)), factsOf(stop, index === day.stops.length && stop.leave >= day.set), ...actions);
  } else if (index === 0) {
    const facts: Fact[] = [[ICONS.car, words.sum(day.stops.length, length(day.total))]],
      { weather } = day;
    if (weather !== null) {
      facts.push([ICONS.temp, words.forecast(weather.city, number(Math.round(Number(weather.minimumTemperature))), number(Math.round(Number(weather.maximumTemperature))))]);
      if (Number(weather.precipitationProbability) >= 20) facts.push([ICONS.rain, day.rain ? words.wet : words.rain(number(weather.precipitationProbability))]);
    }
    fill(
      words.leave(home),
      home,
      clock(day.start),
      null,
      facts,
      button("btn go", ICONS.play, words.start, () => go(1)),
    );
  } else {
    fill(words.back(home), home, clock(day.end), words.drive(length(day.back)), [[ICONS.car, words.estimate]], link("btn go", ICONS.pin, words.maps, wholeDay()), copyButton());
  }
}

function drawLine(): void {
  const home = day.home.n,
    items = [
      { drawing: ICONS.home, hour: clock(day.start), name: `${words.leave(home)} ${home}` },
      ...day.stops.map((stop) => ({ drawing: ICONS[stop.p.k], hour: clock(stop.arrive), name: stop.p.n })),
      { drawing: ICONS.home, hour: clock(day.end), name: `${words.back(home)} ${home}` },
    ];
  line.replaceChildren(
    ...items.map(({ drawing, hour, name }, i) =>
      make("li", {}, make("button", { type: "button", title: name, ariaLabel: `${hour}, ${name}`, onclick: () => go(i) }, icon(drawing), hour)),
    ),
  );
}

let shown = -1;
/** Shows the card of the stop the car is going to. */
function showStop(): void {
  const index = Math.round(between(target));
  if (index === shown) return;
  shown = index;
  [...line.querySelectorAll("button")].forEach((each, i) => (i === index ? each.setAttribute("aria-current", "step") : each.removeAttribute("aria-current")));
  drawCard(index);
  layout();
}
function go(index: number): void {
  target = between(index);
  showStop();
}

/** Writes the day on the page and in its address. */
function draw(): void {
  drawSentence();
  drawLine();
  shown = -1;
  showStop();
  const query = writeTrip(
    trip,
    day.stops.map((stop) => stop.p),
    today,
  );
  history.replaceState(null, "", `?${query}`);
  keep(query);
  languageLink.href = `${location.protocol}//${otherHost(location.host)}/?${query}`;
}

// Making the day again: the planet shrinks away and comes back as another.

let pending: { day: Day; index: number; since: number } | null = null;
let growing: number | null = null;

function remake(next: Day, index: number): void {
  pending = { day: next, index, since: performance.now() };
  if (calm) finishChange();
}
function finishChange(): void {
  if (pending === null) return;
  day = pending.day;
  position = target = pending.index;
  pending = null;
  build();
  draw();
}

function again(): void {
  const next = newDay();
  if (next === null) {
    drawSentence();
    card.textContent = words.none;
    return;
  }
  againButton.classList.remove("spin");
  // Reading the width makes the browser notice that the class went, so that it turns again.
  void againButton.offsetWidth;
  againButton.classList.add("spin");
  setTimeout(() => againButton.classList.remove("spin"), 700);
  remake(next, 0);
}
function change(what: Partial<Trip>): void {
  Object.assign(trip, what);
  again();
}

// Moving along it.

let drag: { x: number; from: number; nearest: number; lastX: number; speed: number } | null = null;
world.addEventListener("pointerdown", (event) => {
  drag = { x: event.clientX, from: position, nearest: Math.round(target), lastX: event.clientX, speed: 0 };
  world.setPointerCapture(event.pointerId);
});
world.addEventListener("pointermove", (event) => {
  if (drag === null) return;
  drag.speed = drag.speed * 0.6 + (drag.lastX - event.clientX) * 0.4;
  drag.lastX = event.clientX;
  target = between(drag.from + (drag.x - event.clientX) / (innerWidth < 860 ? 300 : 520), 0.2);
});
function drop(): void {
  if (drag === null) return;
  const { from, nearest: stop, speed } = drag,
    moved = target - from;
  drag = null;
  if (Math.abs(moved) > 1.1) go(Math.round(target + Math.sign(moved) * 0.2));
  else go(Math.abs(moved) > 0.14 || Math.abs(speed) > 5 ? stop + Math.sign(moved || speed) : stop);
}
world.addEventListener("pointerup", drop);
world.addEventListener("pointercancel", drop);

let wheeled = 0;
world.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    const turned = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (performance.now() - wheeled < 480 || Math.abs(turned) < 6) return;
    wheeled = performance.now();
    go(Math.round(target) + Math.sign(turned));
  },
  { passive: false },
);
addEventListener("keydown", (event) => {
  if (picker.open || (event.target instanceof Element && event.target.matches("select,input"))) return;
  if (event.key === "ArrowRight") go(Math.round(target) + 1);
  if (event.key === "ArrowLeft") go(Math.round(target) - 1);
});

/** Where the planet should stand, and where it stands while it gets there. */
let view: View = { width: 9.8, height: 10.4, dx: 0, dy: 0, tilt: 0.52 };
let viewNow: View | null = null;
let size = "";
function layout(): void {
  const wide = innerWidth >= 860 || (innerWidth > innerHeight && innerWidth >= 600),
    top = say.getBoundingClientRect().bottom,
    bottom = foot.getBoundingClientRect().top;
  // On a phone it stands between the sentence and the card.
  view = wide ? { width: 20, height: 12.6, dx: 0.19, dy: 0.12, tilt: 0.5 } : { width: 9.8, height: 10.4, dx: 0, dy: (top + (bottom - top) * 0.66) / innerHeight - 0.5, tilt: 0.52 };
  const now = `${innerWidth}x${innerHeight}`;
  if (viewNow !== null && size === now) return;
  size = now;
  viewNow = { ...view };
  planet.resize(innerWidth, innerHeight, viewNow);
}
addEventListener("resize", () => {
  layout();
  if (picker.open) drawMap(map, data, day.home, day);
});

/** The hour on the planet: 0 at sunrise and 1 at sunset. It follows the car from one stop to the next. */
function hourAt(place: number): number {
  const middles = day.stops.map((stop, i) => (i === day.stops.length - 1 && stop.leave >= day.set ? day.set - 4 : (stop.arrive + stop.leave) / 2)),
    hours = [day.start, ...middles, day.end],
    i = Math.min(hours.length - 2, Math.max(0, Math.floor(place))),
    from = hours[i],
    to = hours[i + 1];
  return (from + (to - from) * Math.min(1, Math.max(0, place - i)) - day.rise) / (day.set - day.rise);
}

const SHRINK = 0.3;
const GROW = 0.75;
/** How large the planet is while one day gives way to another. */
function sizeAt(now: number): number {
  if (pending !== null) {
    const gone = (now - pending.since) / 1000 / SHRINK;
    if (gone < 1) return 1 - gone ** 2 * 0.97;
    finishChange();
    growing = performance.now();
    return 0.03;
  }
  if (growing === null) return 1;
  const grown = (now - growing) / 1000 / GROW;
  if (grown >= 1) growing = null;
  // It grows past its size and settles back.
  return grown >= 1 ? 1 : Math.max(0.03, 1 + 2.4 * (grown - 1) ** 3 + 1.4 * (grown - 1) ** 2);
}

let before = performance.now();
function tick(now: number): void {
  const seconds = Math.min(0.05, Math.max(0, now - before) / 1000);
  before = now;
  planet.size = sizeAt(now);
  const was = position;
  if (drag !== null) position += (target - position) * Math.min(1, seconds * 18);
  else {
    position += (target - position) * (calm ? 1 : 1 - Math.exp(-seconds * 3.4));
    if (Math.abs(target - position) < 0.0004) position = target;
  }
  if (viewNow !== null && Math.abs(view.dy - viewNow.dy) > 0.0005) {
    viewNow.dy += (view.dy - viewNow.dy) * (calm ? 1 : 1 - Math.exp(-seconds * 5));
    planet.view(viewNow);
  }
  const hour = hourAt(position);
  document.body.classList.toggle("night", hour > 1.05);
  planet.frame(calm ? 3 : now / 1000, position, seconds > 0 ? (position - was) / seconds : 0, hour);
  requestAnimationFrame(tick);
}

// Choosing where to leave from.

function chooseTown(town: Town): void {
  picker.close();
  change({ town: town.n });
}
function drawHits(): void {
  const wanted = fold(search.value.trim()),
    starts = (town: Town): number => Number(fold(town.n).startsWith(wanted)),
    found = wanted === "" ? [] : towns.filter((town) => fold(town.n).includes(wanted)).toSorted((a, b) => starts(b) - starts(a));
  hits.replaceChildren(...found.slice(0, 5).map((town) => make("li", {}, make("button", { type: "button", textContent: town.n, onclick: () => chooseTown(town) }))));
  requestAnimationFrame(() => drawMap(map, data, day.home, day));
}
function openMap(): void {
  search.value = "";
  picker.showModal();
  // A phone would open its keyboard over the map.
  if (matchMedia("(pointer:coarse)").matches) closeButton.focus();
  drawHits();
}
search.addEventListener("input", drawHits);
search.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  hits.querySelector("button")?.click();
});
closeButton.addEventListener("click", () => picker.close());
picker.addEventListener("click", (event) => {
  if (event.target === picker) picker.close();
});
map.addEventListener("click", (event) => {
  const town = townAt(map, towns, event.clientX, event.clientY);
  if (town !== null) chooseTown(town);
});
againButton.addEventListener("click", again);

// What does not change.

const GROUPS_SHOWN: readonly Group[] = ["sea", "way", "town", "mus", "spa"];
for (const group of GROUPS_SHOWN) {
  const dot = make("i");
  dot.style.background = HUES[group];
  legend.append(make("span", {}, dot, words.key[group]));
}
languageLink.textContent = LANGUAGE === "pt" ? "EN" : "PT";
languageLink.hreflang = LANGUAGE === "pt" ? "en" : "pt";
languageLink.ariaLabel = words.otherLanguage;
againButton.append(icon(ICONS.dice));
againButton.ariaLabel = againButton.title = words.again;
closeButton.append(icon(ICONS.x));
closeButton.ariaLabel = words.close;
search.placeholder = search.ariaLabel = words.search;
world.ariaLabel = words.world;

build();
draw();
void document.fonts.ready.then(layout);
tick(performance.now());
boot.classList.add("off");
