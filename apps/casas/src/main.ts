import "@fontsource-variable/gabarito";
import "./styles.css";
import { readHomes, readRate, type Rate, type Town } from "./data.ts";
import { byId, saying } from "./dom.ts";
import { type Language, otherHost } from "./language.ts";
import { kindOf } from "./plan.ts";
import screen from "./screen.html?raw";
import { DEPOSITS, INCOME, type Settings, settingsFrom, written, YEARS } from "./settings.ts";
import { ASSUMED_RATE, budgetOf, payment } from "./sums.ts";
import { slugsOf, slugOf } from "./towns.ts";
import { WORDS } from "./words.ts";
import { type Answer, createWorld } from "./world.ts";

document.body.insertAdjacentHTML("afterbegin", screen);

const COLOURS = ["#ff5f52", "#ffd35c", "#2fae92"] as const; // below a T1, a T1, a T2 or larger
const ONE_ROOM = 52;
const TWO_ROOMS = 72;
const colourOf = (area: number): string => COLOURS[area < ONE_ROOM ? 0 : area < TWO_ROOMS ? 1 : 2];
const FEATURED = ["Lisboa", "Porto", "Bragança", "Coimbra", "Castelo Branco", "Évora", "Beja", "Faro", "Guarda", "Funchal", "Ponta Delgada"];
const KEPT = "casas";

const language: Language = document.documentElement.lang === "en" ? "en" : "pt";
const words = WORDS[language];

const view = {
  ask: byId("ask", HTMLSpanElement),
  size: byId("size", HTMLSpanElement),
  lead: byId("lead", HTMLParagraphElement),
  near: byId("near", HTMLButtonElement),
  legend: byId("legend", HTMLUListElement),
  language: byId("language", HTMLAnchorElement),
  top: byId("top", HTMLElement),
  panel: byId("panel", HTMLElement),
  labels: byId("labels", HTMLDivElement),
  finder: byId("finder", HTMLDivElement),
  search: byId("search", HTMLInputElement),
  found: byId("found", HTMLDivElement),
  income: byId("income", HTMLInputElement),
  incomeText: byId("incomeText", HTMLInputElement),
  flip: byId("flip", HTMLButtonElement),
  tools: byId("tools", HTMLDivElement),
  openSums: byId("openSums", HTMLButtonElement),
  sums: byId("sums", HTMLDialogElement),
  bill: byId("bill", HTMLDListElement),
  share: byId("share", HTMLDivElement),
  years: byId("years", HTMLDivElement),
  deposit: byId("deposit", HTMLDivElement),
  rate: byId("rate", HTMLInputElement),
  rateLabel: byId("rateLabel", HTMLLabelElement),
  notes: byId("notes", HTMLParagraphElement),
  closeSums: byId("closeSums", HTMLButtonElement),
};

/** What was chosen, carried from the other language's address or kept from the last visit. */
function startingSettings(): Settings {
  if (location.search) return settingsFrom(location.search);
  try {
    return settingsFrom(localStorage.getItem(KEPT) ?? "");
  } catch {
    return settingsFrom(""); // a browser that keeps nothing
  }
}
const settings = startingSettings();
if (location.search) history.replaceState(null, "", location.pathname + location.hash);

const homes = await readHomes();
type Priced = Town & { price: number; slug: string };
const slugs = slugsOf(homes.towns);
const towns = homes.towns.flatMap((town): Priced[] => (town.price === null ? [] : [{ ...town, price: town.price, slug: slugs.get(town.code) ?? town.code }]));
const asked = (): Priced | undefined => towns.find((town) => `#${town.slug}` === location.hash);
const first = asked() ?? towns.find((town) => town.name === "Lisboa") ?? towns[0];
if (!first) throw new Error("data.json has no town with a price");
let town = first;
/** The map comes first. A town in the address opens its house. */
let map = asked() === undefined;
/** Whether the page before this one in the browser's history is the map, so that leaving the house goes back to it. */
let fromMap = false;

let published: Rate | null = null;
/** The rate chosen, or INE's to one decimal, or the assumption. */
const rateNow = (): number => settings.rate ?? (published ? Math.round(published.value * 10) / 10 : ASSUMED_RATE);

const number = (n: number): string => Math.round(n).toLocaleString(words.locale, { useGrouping: "always" });
function euros(n: number, step = 1): string {
  const value = number(Math.round(n / step) * step);
  return language === "pt" ? `${value}\u00a0€` : `€${value}`;
}

const canvas = byId("world", HTMLCanvasElement);
const world = createWorld(canvas, homes, {
  onPick(code) {
    const picked = towns.find((other) => other.code === code);
    if (picked) go(picked);
  },
  onFrame: drawLabels,
});

// --- labels over the model ---
type Box = [left: number, top: number, right: number, bottom: number];
const labels = FEATURED.flatMap((name) => towns.filter((other) => other.name === name)).map((labelled) => ({
  town: labelled,
  element: view.labels.appendChild(document.createElement("span")),
  width: 0,
}));
let covered: Box[] = [];
function drawLabels(): void {
  const taken = [...covered];
  for (const label of labels) {
    const [x, y] = map ? world.screen(label.town.code) : [-999, 0];
    const box: Box = [x - label.width / 2, y - 27, x + label.width / 2, y - 4];
    const fits = box[0] > 4 && box[2] < innerWidth - 4 && box[1] > 0;
    const shown = map && fits && taken.every((other) => box[2] + 4 < other[0] || box[0] - 4 > other[2] || box[3] + 4 < other[1] || box[1] - 4 > other[3]);
    label.element.style.visibility = shown ? "visible" : "hidden";
    if (!shown) continue;
    taken.push(box);
    label.element.style.transform = `translate(${box[0].toFixed(1)}px,${box[1].toFixed(1)}px)`;
  }
}

/** The town under the mouse says its name and its size, which a finger learns by tapping. */
let pointed: Priced | null = null;
const tip = view.labels.appendChild(document.createElement("span"));
tip.id = "tip";
function point(next: Priced | null, x = 0, y = 0): void {
  if (next !== pointed) {
    pointed = next;
    if (next) tip.replaceChildren(`${next.name} `, saying("b", `${number(budgetOf(settings, rateNow()) / next.price)}\u00a0m²`));
  }
  tip.style.visibility = next ? "visible" : "hidden";
  canvas.style.cursor = next ? "pointer" : "";
  if (next) tip.style.transform = `translate(${Math.min(x + 14, innerWidth - tip.offsetWidth - 6)}px,${y + 14}px)`;
}
canvas.addEventListener("pointermove", (event) => {
  if (!map || event.pointerType !== "mouse") return;
  const code = event.buttons === 0 ? world.at(event.clientX, event.clientY) : null;
  point(towns.find((other) => other.code === code) ?? null, event.clientX, event.clientY);
});
canvas.addEventListener("pointerleave", () => point(null));

// --- screen ---
/** The closest town where the money buys a T2, or null where nothing says how far it is. */
function nearestTwoRooms(budget: number): { town: Priced; far: number } | null {
  const { at: from, code } = town;
  if (!from) return null;
  let nearest: { town: Priced; far: number } | null = null;
  for (const other of towns) {
    // Nobody moves between the mainland and the islands for the sake of a room.
    if (!other.at || other.code < "1900" !== code < "1900" || budget / other.price < TWO_ROOMS) continue;
    const far = Math.hypot(other.at[0] - from[0], other.at[1] - from[1]);
    if (!nearest || far < nearest.far) nearest = { town: other, far };
  }
  return nearest;
}

let nearest: Priced | null = null;
function drawAnswer(budget: number): void {
  const area = budget / town.price;
  const kind = kindOf(area);
  view.ask.textContent = words.buys;
  view.size.textContent = `${number(area)}\u00a0m²`;
  view.lead.textContent = kind === 0 ? words.small : kind === words.kinds.length - 1 ? words.big : words.home(words.kinds[kind] ?? "");
  const found = area < TWO_ROOMS ? nearestTwoRooms(budget) : null;
  nearest = found?.town ?? null;
  if (found) view.near.textContent = words.near(found.town.name, number(found.far));
  view.near.hidden = !found;
}

function drawMap(budget: number): void {
  view.ask.textContent = words.mapTitle;
  view.size.textContent = "";
  view.near.hidden = true;
  view.lead.textContent = words.lead(towns.filter((other) => budget / other.price >= TWO_ROOMS).length, towns.length);
  view.legend.replaceChildren(
    ...COLOURS.map((colour, i) => {
      const item = document.createElement("li");
      const swatch = document.createElement("i");
      swatch.style.setProperty("--c", colour);
      item.append(swatch, words.legend[i] ?? "");
      return item;
    }),
  );
  for (const label of labels) {
    label.element.replaceChildren(`${label.town.name} `, saying("b", `${number(budget / label.town.price)}\u00a0m²`));
    label.width = label.element.offsetWidth;
  }
}

function update(): void {
  try {
    localStorage.setItem(KEPT, written(settings));
  } catch {
    // A browser that keeps nothing.
  }
  const { income } = settings;
  const budget = budgetOf(settings, rateNow());
  world.show(
    new Map(
      towns.map((other): [string, Answer] => {
        const area = budget / other.price;
        return [other.code, { area, colour: colourOf(area), featured: FEATURED.includes(other.name) }];
      }),
    ),
  );

  view.income.value = String(income);
  view.income.style.setProperty("--p", `${((income - INCOME.min) / (INCOME.max - INCOME.min)) * 100}%`);
  view.income.setAttribute("aria-valuetext", euros(income));
  if (document.activeElement !== view.incomeText) view.incomeText.value = number(income);
  if (document.activeElement !== view.search) view.search.value = map ? "" : town.name;
  view.language.href = `//${otherHost(location.host)}/?${written(settings)}${map ? "" : `#${town.slug}`}`;
  document.body.classList.toggle("map", map);
  view.tools.hidden = view.size.hidden = map;
  view.legend.hidden = !map;
  if (map) drawMap(budget);
  else drawAnswer(budget);
  arrange();
  if (!map) world.enter(town.code, budget / town.price);
  drawSums(budget);
}

/** Buttons of which one is pressed. */
function drawChoices(group: HTMLElement, options: number[], chosen: number, name: (option: number) => string, choose: (option: number) => void): void {
  group.replaceChildren(
    ...options.map((option) => {
      const button = saying("button", name(option));
      button.type = "button";
      button.setAttribute("aria-pressed", String(option === chosen));
      button.addEventListener("click", () => {
        choose(option);
        update();
        group.querySelector<HTMLButtonElement>("[aria-pressed=true]")?.focus();
      });
      return button;
    }),
  );
}

function drawSums(budget: number): void {
  const amounts = [euros(budget, 1000), euros((budget * settings.deposit) / 100, 100), euros(payment(settings), 5), euros(town.price)];
  view.bill.replaceChildren(...words.bill.flatMap((name, i) => [saying("dt", name), saying("dd", amounts[i] ?? "")]));
  drawChoices(
    view.share,
    [0, 1, 2],
    settings.share,
    (i) => words.shares[i] ?? "",
    (option) => (settings.share = option),
  );
  drawChoices(view.years, YEARS, settings.years, words.yearsOf, (option) => (settings.years = option));
  drawChoices(
    view.deposit,
    DEPOSITS,
    settings.deposit,
    (option) => `${option}%`,
    (option) => (settings.deposit = option),
  );
  const rate = rateNow();
  view.rate.value = String(rate);
  view.rate.style.setProperty("--p", `${((rate - 1) / 5) * 100}%`);
  view.rateLabel.textContent = words.rate(rate.toLocaleString(words.locale, { minimumFractionDigits: 1 }));
}

function drawNotes(): void {
  const month = published && new Date(`${published.month}-01T12:00:00Z`).toLocaleDateString(words.locale, { month: "long", year: "numeric", timeZone: "UTC" });
  view.notes.innerHTML = words.notes(homes.year, month ? words.rateFrom(month) : words.rateGuess);
}

function speak(): void {
  byId("whereLabel", HTMLLabelElement).textContent = words.where;
  byId("incomeLabel", HTMLLabelElement).textContent = words.income;
  byId("sumsTitle", HTMLHeadingElement).textContent = words.sumsTitle;
  byId("shareLabel", HTMLLegendElement).textContent = words.share;
  byId("yearsLabel", HTMLLegendElement).textContent = words.years;
  byId("depositLabel", HTMLLegendElement).textContent = words.deposit;
  view.flip.textContent = words.toMap;
  view.search.placeholder = words.tap;
  view.openSums.textContent = words.sums;
  view.closeSums.textContent = words.close;
  view.language.textContent = words.other;
  view.language.lang = view.language.hreflang = words.other.toLowerCase();
  view.language.setAttribute("aria-label", words.otherName);
  view.incomeText.setAttribute("aria-label", words.income);
  drawNotes();
}

/** Tells the model which part of the screen the words leave free. */
let left = "";
function arrange(): void {
  const side = matchMedia("(min-width:860px) and (min-height:520px)").matches;
  const [top, panel] = [view.top.getBoundingClientRect(), view.panel.getBoundingClientRect()];
  covered = [
    [top.left, 0, top.right, top.bottom],
    [panel.left, panel.top, panel.right, innerHeight],
    [innerWidth - 64, 0, innerWidth, 64],
  ];
  const space = side ? { left: panel.right + 8, right: 20, top: 20, bottom: 20 } : { left: 6, right: 6, top: top.bottom + 4, bottom: innerHeight - panel.top + 8 };
  const key = JSON.stringify([space, innerWidth, innerHeight]);
  if (key === left) return;
  left = key;
  world.leave(space);
}
function rearrange(): void {
  left = "";
  update();
}

/** Shows a town's house, or the map. */
function show(next: Priced | null): void {
  map = next === null;
  if (next) town = next;
  else {
    fromMap = false;
    world.leaveHome();
  }
  point(null);
  update();
}
function go(next: Priced): void {
  if (map) {
    history.pushState(null, "", `#${next.slug}`);
    fromMap = true;
  } else history.replaceState(null, "", `#${next.slug}`);
  show(next);
}
function openMap(): void {
  if (fromMap) {
    history.back(); // `popstate` shows the map
    return;
  }
  history.replaceState(null, "", location.pathname);
  show(null);
}

// --- hands ---
view.income.addEventListener("input", () => {
  settings.income = Number(view.income.value);
  update();
});
view.incomeText.addEventListener("focus", () => {
  view.incomeText.value = String(settings.income);
  view.incomeText.select();
});
view.incomeText.addEventListener("keydown", (event) => {
  if (event.key === "Enter") view.incomeText.blur();
});
view.incomeText.addEventListener("blur", () => {
  const typed = Number(view.incomeText.value.replace(/\D/g, ""));
  if (typed) settings.income = Math.min(INCOME.max, Math.max(INCOME.min, typed));
  update();
  view.incomeText.value = number(settings.income);
});
view.rate.addEventListener("input", () => {
  settings.rate = Number(view.rate.value);
  update();
});
view.flip.addEventListener("click", openMap);
view.near.addEventListener("click", () => {
  if (nearest) go(nearest);
});
view.openSums.addEventListener("click", () => view.sums.showModal());
view.closeSums.addEventListener("click", () => view.sums.close());
view.sums.addEventListener("click", (event) => {
  if (event.target === view.sums) view.sums.close();
});
addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !map && !view.sums.open && document.activeElement !== view.search) openMap();
});

let chosen = 0;
function matches(): Priced[] {
  const wanted = slugOf(view.search.value.trim());
  if (!wanted) return [];
  const where = (other: Priced): number => slugOf(other.name).indexOf(wanted);
  return towns
    .filter((other) => where(other) >= 0)
    .sort((a, b) => where(a) - where(b) || a.name.localeCompare(b.name, "pt"))
    .slice(0, 5);
}
function pick(picked: Priced): void {
  view.search.blur();
  go(picked);
}
function drawFound(): void {
  const list = matches();
  const open = view.search.value.trim() !== "";
  view.found.hidden = !open;
  view.search.setAttribute("aria-expanded", String(open));
  chosen = Math.min(chosen, Math.max(0, list.length - 1));
  view.found.replaceChildren(
    ...list.map((other, i) => {
      const button = saying("button", other.name);
      button.type = "button";
      button.id = `found-${i}`;
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", String(i === chosen));
      button.classList.toggle("on", i === chosen);
      button.append(saying("small", other.district));
      button.addEventListener("pointerdown", (event) => event.preventDefault());
      button.addEventListener("click", () => pick(other));
      return button;
    }),
  );
  if (list.length > 0) view.search.setAttribute("aria-activedescendant", `found-${chosen}`);
  else view.search.removeAttribute("aria-activedescendant");
  if (open && list.length === 0) view.found.append(saying("small", words.none));
}
view.search.addEventListener("input", () => {
  chosen = 0;
  drawFound();
});
view.search.addEventListener("blur", () => {
  view.found.hidden = true;
  view.search.setAttribute("aria-expanded", "false");
  view.search.removeAttribute("aria-activedescendant");
  view.search.value = map ? "" : town.name;
});
view.search.addEventListener("focus", () => view.search.select());
view.search.addEventListener("keydown", (event) => {
  const list = matches();
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    chosen = (chosen + (event.key === "ArrowDown" ? 1 : -1) + list.length) % (list.length || 1);
    drawFound();
  }
  const picked = list[chosen];
  if (event.key === "Enter" && picked) pick(picked);
  if (event.key === "Escape") view.search.blur();
});

const dark = matchMedia("(prefers-color-scheme: dark)");
const theme = (): void => world.paint(dark.matches ? "night" : "day");
dark.addEventListener("change", theme);
let waiting = 0;
addEventListener("resize", () => {
  clearTimeout(waiting);
  waiting = window.setTimeout(rearrange, 60);
});
addEventListener("popstate", () => {
  const next = asked() ?? null;
  // Forward again from the map, so that the way out is still back.
  if (map && next) fromMap = true;
  show(next);
});

speak();
theme();
update();
world.settle();
void document.fonts.ready.then(rearrange);
published = await readRate();
if (published) {
  drawNotes();
  update();
}
