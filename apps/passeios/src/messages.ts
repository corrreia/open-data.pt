import type { Mood } from "./day.ts";
import type { Language } from "./language.ts";
import type { Kind, VillageNetwork } from "./places.ts";

/** The groups a place is coloured by on the map. */
export type Group = "sea" | "way" | "town" | "mus" | "spa";
type Said = (value: string) => string;

export interface Messages {
  /** The sentence at the top. Each part but the words between is something to press. */
  say: (day: Node, town: Node, range: Node, mood: Node, name: string) => (Node | string)[];
  today: string;
  tomorrow: string;
  range: Record<35 | 60 | 95, string>;
  mood: Record<Mood, string>;
  kind: Record<Kind, string>;
  key: Record<Group, string>;
  net: Record<VillageNetwork, string>;
  leave: Said;
  back: Said;
  drive: Said;
  sunset: Said;
  lunch: Said;
  until: Said;
  loop: Said;
  there: Said;
  part: Said;
  takes: Said;
  blue: string;
  acc: string;
  off: string;
  wave: (low: string, high: string) => string;
  water: Said;
  champ: string;
  hours: string;
  monday: string;
  approx: string;
  spa: string;
  forecast: (city: string, low: string, high: string) => string;
  rain: Said;
  wet: string;
  sum: (stops: number, drive: string) => string;
  swap: string;
  directions: string;
  more: string;
  start: string;
  maps: string;
  copy: string;
  copied: string;
  again: string;
  search: string;
  close: string;
  otherLanguage: string;
  world: string;
  none: string;
  noWebGl: string;
  estimate: string;
  chooseDay: string;
  chooseRange: string;
  chooseMood: string;
}

// Some municipalities take an article, so one leaves "do Porto" and "da Guarda". The others take only "de".
const ARTICLES = new Map<string, "o" | "a" | "as" | "os">([
  ["Porto", "o"],
  ["Funchal", "o"],
  ["Barreiro", "o"],
  ["Seixal", "o"],
  ["Montijo", "o"],
  ["Cartaxo", "o"],
  ["Entroncamento", "o"],
  ["Bombarral", "o"],
  ["Cadaval", "o"],
  ["Crato", "o"],
  ["Gavião", "o"],
  ["Fundão", "o"],
  ["Sabugal", "o"],
  ["Redondo", "o"],
  ["Alandroal", "o"],
  ["Marco de Canaveses", "o"],
  ["Peso da Régua", "o"],
  ["Nordeste", "o"],
  ["Corvo", "o"],
  ["Guarda", "a"],
  ["Covilhã", "a"],
  ["Figueira da Foz", "a"],
  ["Amadora", "a"],
  ["Moita", "a"],
  ["Nazaré", "a"],
  ["Lousã", "a"],
  ["Maia", "a"],
  ["Trofa", "a"],
  ["Golegã", "a"],
  ["Batalha", "a"],
  ["Mealhada", "a"],
  ["Murtosa", "a"],
  ["Sertã", "a"],
  ["Vidigueira", "a"],
  ["Chamusca", "a"],
  ["Póvoa de Varzim", "a"],
  ["Póvoa de Lanhoso", "a"],
  ["Marinha Grande", "a"],
  ["Horta", "a"],
  ["Madalena", "a"],
  ["Calheta", "a"],
  ["Ponta do Sol", "a"],
  ["Ribeira Brava", "a"],
  ["Ribeira Grande", "a"],
  ["Povoação", "a"],
  ["Azambuja", "a"],
  ["Lourinhã", "a"],
  ["Caldas da Rainha", "as"],
  ["Lajes do Pico", "as"],
  ["Lajes das Flores", "as"],
  ["Velas", "as"],
  ["Arcos de Valdevez", "os"],
]);
const AT = { o: "ao", a: "à", as: "às", os: "aos" };
const article = (name: string): "o" | "a" | "as" | "os" | undefined => ARTICLES.get(name.replace(/ \(.*/, ""));
const de = (name: string): string => `d${article(name) ?? "e"}`;
const ao = (name: string): string => {
  const found = article(name);
  return found === undefined ? "a" : AT[found];
};

const PT: Messages = {
  say: (day, town, range, mood, name) => [day, ` saio ${de(name)} `, town, " guio até ", range, " e apetece\u2011me ", mood, "."],
  today: "Hoje",
  tomorrow: "Amanhã",
  range: { 35: "meia hora", 60: "uma hora", 95: "hora e meia" },
  mood: { all: "um pouco de tudo", sea: "ver o mar", walk: "andar a pé", bike: "pedalar", past: "aldeias e história", rest: "descansar" },
  kind: { p: "Praia", r: "Praia fluvial", s: "Surf", w: "A pé", b: "De bicicleta", a: "Aldeia", m: "Museu", u: "Património mundial", f: "Património religioso", t: "Termas" },
  key: { sea: "Praias e surf", way: "Trilhos e bicicleta", town: "Aldeias", mus: "Museus e património", spa: "Termas" },
  net: { x: "Aldeias do Xisto", h: "Aldeias Históricas", m: "Aldeias de Montanha", v: "Aldeias Vinhateiras do Douro" },
  leave: (n) => `Sais ${de(n)}`,
  back: (n) => `De volta ${ao(n)}`,
  drive: (m) => `${m} de carro`,
  sunset: (h) => `Pôr do sol às ${h}`,
  lunch: (h) => `Almoço por perto às ${h}`,
  until: (h) => `até às ${h}`,
  loop: (k) => `${k} km, circular`,
  there: (k) => `${k} km para cada lado`,
  part: (k) => `Troço de um percurso de ${k} km`,
  takes: (h) => `Cerca de ${h}`,
  blue: "Bandeira Azul",
  acc: "Praia acessível",
  off: "Sem vigilância nesta altura",
  wave: (a, b) => `Ondas de ${a} a ${b} m`,
  water: (t) => `Água a ${t}°`,
  champ: "Recebe campeonatos",
  hours: "Confirma o horário antes de ir",
  monday: "Muitos museus fecham à segunda",
  approx: "Localização aproximada",
  spa: "Programas de bem-estar",
  forecast: (c, a, b) => `${a}° a ${b}° (previsão para ${c})`,
  rain: (r) => `${r}% de probabilidade de chuva`,
  wet: "Dá chuva: escolhi mais sítios abrigados",
  sum: (n, h) => `${n} paragens, ${h} de carro`,
  swap: "Trocar",
  directions: "Como chegar",
  more: "Site",
  start: "Arrancar",
  maps: "Abrir no Google Maps",
  copy: "Copiar o dia",
  copied: "Copiado",
  again: "Outro passeio",
  search: "De onde sais?",
  close: "Fechar",
  world: "O planeta do teu dia. Arrasta para os lados ou usa as setas para andar.",
  none: "Não encontrei sítios a essa distância.",
  estimate: "Tempos sem trânsito, pelas estradas do OpenStreetMap e da Overture Maps",
  otherLanguage: "Switch to English",
  noWebGl: "Este browser não consegue desenhar em 3D.",
  chooseDay: "Dia",
  chooseRange: "Quanto queres guiar",
  chooseMood: "O que te apetece",
};

const EN: Messages = {
  say: (day, town, range, mood) => [day, " I leave ", town, " drive up to ", range, " and fancy ", mood, "."],
  today: "Today",
  tomorrow: "Tomorrow",
  range: { 35: "half an hour", 60: "an hour", 95: "an hour and a half" },
  mood: { all: "a bit of everything", sea: "the sea", walk: "a walk", bike: "a bike ride", past: "villages and history", rest: "a rest" },
  kind: { p: "Beach", r: "River beach", s: "Surf", w: "On foot", b: "By bike", a: "Village", m: "Museum", u: "World Heritage", f: "Religious heritage", t: "Thermal spa" },
  key: { sea: "Beaches and surf", way: "Trails and cycling", town: "Villages", mus: "Museums and heritage", spa: "Thermal spas" },
  net: { x: "Schist Villages", h: "Historic Villages", m: "Mountain Villages", v: "Douro Wine Villages" },
  leave: () => "Leaving",
  back: () => "Back in",
  drive: (m) => `${m} drive`,
  sunset: (h) => `Sunset at ${h}`,
  lunch: (h) => `Lunch nearby at ${h}`,
  until: (h) => `until ${h}`,
  loop: (k) => `${k} km loop`,
  there: (k) => `${k} km each way`,
  part: (k) => `Part of a ${k} km route`,
  takes: (h) => `About ${h}`,
  blue: "Blue Flag",
  acc: "Accessible beach",
  off: "No lifeguards at this time of year",
  wave: (a, b) => `Waves ${a} to ${b} m`,
  water: (t) => `Water at ${t}°`,
  champ: "Hosts competitions",
  hours: "Check opening hours before you go",
  monday: "Many museums close on Mondays",
  approx: "Approximate location",
  spa: "Wellness programmes",
  forecast: (c, a, b) => `${a}° to ${b}° (forecast for ${c})`,
  rain: (r) => `${r}% chance of rain`,
  wet: "Rain ahead, so I picked more sheltered places",
  sum: (n, h) => `${n} stops, ${h} of driving`,
  swap: "Swap",
  directions: "Directions",
  more: "Website",
  start: "Set off",
  maps: "Open in Google Maps",
  copy: "Copy the day",
  copied: "Copied",
  again: "Another trip",
  search: "Where do you start?",
  close: "Close",
  world: "The planet of your day. Drag sideways or use the arrow keys to move.",
  none: "No places found within that distance.",
  estimate: "Times without traffic, on OpenStreetMap roads, from Overture Maps",
  otherLanguage: "Mudar para português",
  noWebGl: "This browser cannot draw in 3D.",
  chooseDay: "Day",
  chooseRange: "How far you will drive",
  chooseMood: "What you fancy",
};

export const MESSAGES = { pt: PT, en: EN } satisfies Record<Language, Messages>;
