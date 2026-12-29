import "@fontsource-variable/figtree";
import "./styles.css";
import { baby, bed, isScene, sitting, standing } from "./figures.ts";
import { type Hospital, LOCAL, type Local, NATIONAL, type National, type SiteData } from "./format.ts";
import { type Language, otherHost } from "./language.ts";
import { monthIn, WORDS } from "./words.ts";

/** An element that `index.html` and `en.html` are known to have. */
function need<T extends Element>(selector: string, kind: new () => T): T {
  const found = document.querySelector(selector);
  if (!(found instanceof kind)) throw new Error(`The page has no ${selector}`);
  return found;
}

const chooseButton = need("#choose", HTMLButtonElement);
const hospitalName = need("#name", HTMLElement);
const languageLink = need("#language", HTMLAnchorElement);
const picker = need("#picker", HTMLDialogElement);
const search = need("#search", HTMLInputElement);
const results = need("#list", HTMLElement);
const shut = need("#shut", HTMLButtonElement);
const main = need("#posters", HTMLElement);

const { hospitals, country, month, national }: SiteData = await (await fetch("/data.json")).json();
const language: Language = document.documentElement.lang.startsWith("en") ? "en" : "pt";
const words = WORDS[language];

const KEY = "em-cada-10";
const remembered = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // Storage is refused in some private windows; the page works without it.
  }
};
const remember = (id: string): void => {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // As above.
  }
};
const find = (id: string | null): Hospital | undefined => hospitals.find((h) => h.id === id);
const first = find(location.hash.slice(1)) ?? find(remembered()) ?? find("santa-maria") ?? hospitals[0];
if (!first) throw new Error("data.json has no hospitals");
let hospital: Hospital = first;

function make<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", className = ""): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

interface Poster {
  section: HTMLElement;
  title: HTMLElement;
  note: HTMLElement;
  ten: HTMLElement;
}

/** Person `i` of a poster. The beds are drawn with the figures, because there may be more than ten patients. */
function person(key: Local | National, i: number): string {
  if (key === "beds") return "";
  if (key === "urgency") return sitting(i);
  if (key === "doctor") return sitting(i, true);
  if (key === "births") return baby(i);
  const counts = key === "weight" || key === "back" || key === "smoke" ? i < Math.round((national[key]?.share ?? 0) / 10) : true;
  return standing(i, isScene(key) ? key : undefined, counts);
}

/** The posters are drawn once; another hospital only changes which figures are in colour. */
function draw(key: Local | National): Poster {
  const section = make("section", "", `poster ${key}`);
  const [title, note, ten] = [make("h2"), make("p"), make("div", "", "ten")];
  ten.innerHTML = Array.from({ length: 10 }, (_, i) => person(key, i)).join("");
  section.append(title, note, ten);
  main.append(section);
  return { section, title, note, ten };
}
const local = LOCAL.map((key) => ({ key, ...draw(key) }));
const whole = NATIONAL.flatMap((key) => {
  const survey = national[key];
  return survey ? [{ key, ...survey, ...draw(key) }] : [];
});

/** Says "7 in every 10", and puts seven of the figures in colour. */
function colour({ title, ten }: Poster, tens: string, what: string, n: number): void {
  title.replaceChildren(make("b", tens), what);
  [...ten.children].forEach((figure, i) => figure.classList.toggle("off", i >= n));
}

function showCountry(): void {
  for (const poster of whole) {
    const { share, year } = poster;
    const n = Math.round(share / 10);
    colour(poster, words.of(n), words[poster.key](n), n);
    poster.note.textContent = words.national[poster.key](Math.round(share), year);
  }
}

function showHospital(): void {
  label();
  document.title = `${hospital.name}, ${words.page}`;
  languageLink.href = `${location.protocol}//${otherHost(location.host)}/#${hospital.id}`;
  for (const poster of local) {
    const { key } = poster;
    const fact = hospital[key];
    poster.section.hidden = !fact;
    if (!fact) continue;
    const n = Math.round(fact.share / 10);
    const over = key === "beds" && n > 10;
    if (key === "beds") poster.ten.innerHTML = Array.from({ length: Math.max(10, n) }, (_, i) => bed(i, i < n, i >= 10)).join("");
    colour(poster, over ? words.over(n) : words.of(n), over ? words.bedsOver : words[key](n), n);
    poster.title.classList.toggle("over", over);
    const { count, month: from = month, noColour = 0 } = fact;
    const notes = [words.compare(Math.round(fact.share), Math.round(country[key]))];
    if (key !== "consultation" && count !== undefined) notes.push(words.count[key](count, from));
    if (noColour >= 5) notes.push(words.noColour(Math.round(noColour)));
    if (key === "beds" && fact.month) notes.push(words.old(fact.month));
    poster.note.textContent = notes.join(" ");
  }
}

/** Over the last posters, which are not about the hospital, the button says so. */
let overCountry = false;
const label = (): void => {
  hospitalName.textContent = overCountry ? words.whole : hospital.name;
};
addEventListener(
  "scroll",
  () => {
    const now = (whole[0]?.section.getBoundingClientRect().top ?? Infinity) < 60;
    if (now === overCountry) return;
    overCountry = now;
    label();
  },
  { passive: true },
);

function choose(next: Hospital): void {
  hospital = next;
  history.replaceState(null, "", `#${next.id}`);
  remember(next.id);
  showHospital();
  if (overCountry) scrollTo(0, 0);
}

const plain = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Words of a hospital's name that tell none apart. */
const COMMON = ["hospital", "de", "do", "da"];

function list(): void {
  const asked = plain(search.value)
    .split(/\s+/)
    .filter((word) => word && !COMMON.includes(word));
  const found = hospitals.filter((h) => asked.every((word) => plain(`${h.name} ${h.sites}`).includes(word))).sort((a, b) => a.name.localeCompare(b.name, "pt"));
  results.replaceChildren(
    ...found.map((h) => {
      const button = make("button");
      button.type = "button";
      if (h === hospital) button.setAttribute("aria-current", "true");
      button.append(make("b", h.name), make("span", h.sites));
      button.addEventListener("click", () => {
        picker.close();
        choose(h);
      });
      const item = make("li");
      item.append(button);
      return item;
    }),
  );
  if (!found.length) results.append(make("p", words.none));
}

chooseButton.addEventListener("click", () => {
  search.value = "";
  list();
  picker.showModal();
  results.querySelector("[aria-current]")?.scrollIntoView({ block: "center" });
});
search.addEventListener("input", list);
search.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault(); // Closing gives the focus back to the button that opened this, which the same key would press.
  results.querySelector("button")?.click();
});
shut.addEventListener("click", () => picker.close());
picker.addEventListener("click", (event) => {
  if (event.target === picker) picker.close();
});
addEventListener("hashchange", () => {
  const next = find(location.hash.slice(1));
  if (next && next !== hospital) choose(next);
});

languageLink.textContent = words.other;
languageLink.ariaLabel = words.otherLabel;
chooseButton.title = words.choose;
need("#pickerTitle", HTMLElement).textContent = words.pickerTitle;
search.placeholder = words.search;
search.ariaLabel = words.search;
shut.ariaLabel = words.close;
need("#source", HTMLElement).innerHTML = words.source(monthIn(words.lang, { month: "long", year: "numeric" })(month), national.weight.year);
showCountry();
showHospital();
