/** The places a day is made of, from the products that have them. */
import type { Kind, Place, Places, Town, VillageNetwork } from "../src/places.ts";
import { distance } from "../src/roads.ts";
import { read } from "./api.ts";
import { finder, type Geometry, join, km, lengthOf, linesOf, pack, type Point, polygonsOf, thin } from "./lines.ts";
import { type Locality, townsOf } from "./towns.ts";

type Bare = Omit<Place, "h">;
interface Located {
  longitude: number;
  latitude: number;
}
interface Beach extends Located {
  "Nome": string;
  "Código": string;
  "Município": string;
  "Qualidade água balnear": string;
  /** 2 is a river or lake. */
  "Categoria água balnear": number;
  "InfoPraia": string | null;
  "Bandeira azul": boolean;
  "Acessível": boolean;
  "Vigilância": boolean;
  "Risco derrocada": boolean;
  "Início época balnear": string;
  "Fim época balnear": string;
}
/** Turismo de Portugal's lists of points share these fields. */
interface Attraction extends Located {
  "Denominação": string;
  "Concelho": string;
  "Website"?: string | null;
  "Website [Aldeias do Xisto]"?: string | null;
  "Realizacao de campeonatos"?: string | null;
  "Programas de Bem-Estar"?: string | null;
}
interface Museum {
  "Nome, entidade, organização... (Títle 1)": string;
  "Concelho Localidade (Spatial Coverage 2)": string | null;
  "Website ou página web (Source)": string | null;
}
interface Route {
  "Denominaca": string;
  "ExtTotalRo": number | null;
  "Website": string | null;
  geometry: Geometry | null;
}
interface MafraRoute {
  "Name": string;
  "Descricao": string;
  "Tipologia": string;
  geometry: Geometry | null;
}

const fold = (text: string): string =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^\p{L}\p{N}]/gu, "");

/** The first address in a field that may hold several, or words about one. */
export function addressIn(text: string | null | undefined): string | undefined {
  const [found] = /https?:\/\/[^\s"<>]+|www\.[^\s"<>]+/.exec(text ?? "") ?? [];
  if (found === undefined) return undefined;
  const address = found.startsWith("http") ? found : `http://${found}`;
  return URL.canParse(address) ? address : undefined;
}

const SMALL_WORDS = new Set(["de", "da", "do", "das", "dos", "e", "a", "o"]);
/** A name in capitals, as names are written. */
export const titled = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .split(" ")
    .map((word, i) => (i > 0 && SMALL_WORDS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");

/** A route's name without its code, its file's name or the site it was drawn on. */
export function routeName(name: string): string {
  let out = name
    .replace(/\s*\/\s*(Walking|Cycling)/g, "")
    .replace(/\s+on AllTrails|Wikiloc - /g, "")
    .replace(/^Centro de BTT /, "BTT ")
    .replace(/^((?:Percurso|Pecurso) .*?) \(Centro Cycling'Portugal (?:d[aeo] )?(.*?)\)?$/, "$1, $2")
    .replace(/^Pecurso/, "Percurso");
  if (!out.startsWith("GR")) out = out.replace(/^(?:PR|PL|PP)\s?\d+[ _]?(?:[A-Z]{3}(?:-[A-Z]{3})*)?\s*[-–_]\s*/, "");
  out = out
    .replace(/_?MFR_?/g, " ")
    .replaceAll("_", " ")
    .replace(/^[\s\-–]+|[\s\-–]+$/g, "");
  return out.charAt(0).toUpperCase() + out.slice(1);
}

const tourism = <Row>(name: string): Promise<Row[]> => read<Row>(`turismo-portugal-${name}`);
/** Kilometres a route may have to be done whole in a day, and what a longer one is cut into, there and back. */
const ROUTES = { w: { least: 1.5, most: 15, part: 4 }, b: { least: 4, most: 45, part: 12 } };

class Gatherer {
  readonly places: Bare[] = [];
  private readonly known = new Set<string>();
  private readonly towns: readonly Omit<Town, "h">[];
  private readonly municipalityAt: (longitude: number, latitude: number) => string | undefined;

  constructor(towns: readonly Omit<Town, "h">[], municipalityAt: (longitude: number, latitude: number) => string | undefined) {
    this.towns = towns;
    this.municipalityAt = municipalityAt;
  }

  /** Keeps a place, once. Where its source does not say the municipality, it is the one it falls in. */
  add(k: Kind, name: string, { longitude, latitude }: Located, municipality?: string, more: Partial<Bare> = {}): void {
    const n = name.replace(/\s+/g, " ").trim(),
      key = `${k}${fold(n)}${longitude.toFixed(2)},${latitude.toFixed(2)}`;
    if (n === "" || this.known.has(key)) return;
    this.known.add(key);
    const at = { o: Number(longitude.toFixed(4)), a: Number(latitude.toFixed(4)) },
      town = this.towns.reduce((best, each) => (distance(each, at) < distance(best, at) ? each : best));
    const kept = Object.entries(more).filter(([, value]) => value !== undefined && value !== false && value !== null && value !== 0);
    this.places.push({ k, n, ...at, c: municipality ?? this.municipalityAt(longitude, latitude) ?? town.n, i: town.i, ...Object.fromEntries(kept) });
  }

  /** Keeps a route: whole if a day has room for it, and otherwise every second part of it. */
  route(k: "w" | "b", name: string, geometry: Geometry | null, kilometres: number | null, website: string | null): void {
    const paths = join(linesOf(geometry)),
      { least, most, part } = ROUTES[k],
      u = addressIn(website),
      n = routeName(name),
      main = paths.toSorted((a, b) => lengthOf(b) - lengthOf(a))[0];
    if (main === undefined) return;
    const start = ([longitude, latitude]: Point): Located => ({ longitude, latitude }),
      total = kilometres || lengthOf(main),
      loop = km(main[0], main[main.length - 1]) < 0.6;
    if (total >= least && total <= most && lengthOf(main) > total * 0.55 && (loop || total <= most * 0.55)) {
      this.add(k, n, start(main[0]), undefined, { u, km: Number(total.toFixed(1)), loop, g: pack(thin(main, 70)) });
      return;
    }
    for (const path of paths) {
      const whole = Math.round(kilometres || lengthOf(path));
      let line = [path[0]],
        length = 0,
        count = 0;
      for (let i = 1; i < path.length; i++) {
        line.push(path[i]);
        length += km(path[i - 1], path[i]);
        if (length < part) continue;
        if (count % 2 === 0) this.add(k, n, start(line[0]), undefined, { u, km: Number(length.toFixed(1)), part: whole, g: pack(thin(line, 34)) });
        line = [path[i]];
        length = 0;
        count++;
      }
    }
  }
}

async function beaches(to: Gatherer): Promise<void> {
  const [rows, sizes] = await Promise.all([read<Beach>("apa-bathing-beaches"), read<{ codigo_praia: string; cap_ocup: number | null }>("apa-beach-occupancy")]),
    capacity = new Map(sizes.map((row) => [row.codigo_praia, row.cap_ocup]));
  for (const row of rows) {
    if (row["Qualidade água balnear"] !== "Água adequada a banhos") continue;
    to.add(row["Categoria água balnear"] === 2 ? "r" : "p", row.Nome, row, titled(row["Município"]), {
      u: addressIn(row.InfoPraia),
      cap: capacity.get(row["Código"]) ?? undefined,
      blue: row["Bandeira azul"],
      acc: row["Acessível"],
      guard: row["Vigilância"],
      cliff: row["Risco derrocada"],
      s0: row["Início época balnear"].slice(0, 10),
      s1: row["Fim época balnear"].slice(0, 10),
    });
  }
}

const VILLAGES: readonly [product: string, net: VillageNetwork][] = [
  ["schist-villages", "x"],
  ["historic-villages", "h"],
  ["mountain-villages", "m"],
  ["wine-villages", "v"],
];
async function attractions(to: Gatherer): Promise<void> {
  for (const row of await tourism<Attraction>("surf-spots")) {
    to.add("s", row["Denominação"], row, row.Concelho, { u: addressIn(row.Website), champ: row["Realizacao de campeonatos"] === "Sim" });
  }
  for (const [product, net] of VILLAGES) {
    for (const row of await tourism<Attraction>(product)) to.add("a", row["Denominação"], row, row.Concelho, { u: addressIn(row["Website [Aldeias do Xisto]"]), net });
  }
  for (const row of await tourism<Located & { Denominacao: string; Website: string | null }>("unesco-world-heritage")) {
    to.add("u", row.Denominacao.split(" - ")[0], row, undefined, { u: addressIn(row.Website) });
  }
  for (const product of ["marian-shrines", "jewish-heritage", "islamic-heritage"]) {
    for (const row of await tourism<Attraction>(product)) to.add("f", row["Denominação"], row, row.Concelho, { u: addressIn(row.Website) });
  }
  for (const row of await tourism<Attraction>("thermal-spas")) {
    to.add("t", row["Denominação"], row, row.Concelho, { u: addressIn(row.Website), spa: row["Programas de Bem-Estar"] === "Sim" });
  }
}

/** Lisbon's museums come from the city's own list, which has their doors. The country's has only the municipality. */
async function museums(to: Gatherer, towns: readonly Omit<Town, "h">[]): Promise<void> {
  const lisbon = await read<Located & { "Designação": string; "Site": string | null }>("lisbon-museums");
  for (const row of lisbon) to.add("m", row["Designação"], row, "Lisboa", { u: addressIn(row.Site) });
  const inLisbon = new Set(lisbon.map((row) => fold(row["Designação"]))),
    byName = new Map(towns.map((town) => [fold(town.n), town]));
  let lost = 0;
  for (const row of await read<Museum>("portuguese-museums")) {
    const name = row["Nome, entidade, organização... (Títle 1)"],
      municipality = row["Concelho Localidade (Spatial Coverage 2)"]?.trim() ?? "";
    if (municipality === "Lisboa" || inLisbon.has(fold(name))) continue;
    const town = byName.get(fold(municipality));
    if (town === undefined) {
      lost++;
      continue;
    }
    const bare = name.trimEnd().endsWith(`(${municipality})`) ? name.slice(0, name.lastIndexOf("(")) : name;
    to.add("m", bare, { longitude: town.o, latitude: town.a }, town.n, { u: addressIn(row["Website ou página web (Source)"]), approx: true });
  }
  console.log(`${lost} museums left out, for want of a municipality`);
}

const WALKS = ["other-walking-routes", "walking-greenways", "long-distance-walking-routes", "santiago-routes", "fatima-routes"];
const RIDES = ["other-cycling-routes", "cycling-greenways", "eurovelo-routes"];
async function routes(to: Gatherer): Promise<void> {
  for (const row of await read<MafraRoute>("mafra-circuitos-pedestres-btt")) {
    const named = row.Name.trim(),
      code = named === "" || named.startsWith("Map -") || /^P[LR]?P? ?\d+(_MFR)?$/.test(routeName(named)),
      name = (code ? row.Descricao.replace(/^PL[\d_]+/, "").trim() : named).replace(/\s*\d\d\.\d\d\.\d{4}/, "");
    to.route(row.Tipologia === "Pedestre" ? "w" : "b", name, row.geometry, null, null);
  }
  const done = new Set<string>();
  for (const [k, products] of [["w", WALKS] as const, ["b", RIDES] as const]) {
    for (const product of products) {
      for (const row of await tourism<Route>(product)) {
        const key = k + fold(row.Denominaca);
        if (done.has(key)) continue;
        done.add(key);
        to.route(k, row.Denominaca, row.geometry, row.ExtTotalRo, row.Website);
      }
    }
  }
}

/** The outline of the land, from the areas IPMA warns by, which have the islands' coasts too. */
async function outline(): Promise<Places["outline"]> {
  const areas = await read<{ surface: string; geometry: Geometry | null }>("ipma-warning-areas");
  return areas
    .filter((row) => row.surface === "land")
    .flatMap((row) => polygonsOf(row.geometry))
    .map((rings) => rings[0].map(([x, y]): [number, number] => [Number(x.toFixed(2)), Number(y.toFixed(2))]))
    .filter((ring) => ring.length > 8);
}

export interface Gathered {
  towns: Omit<Town, "h">[];
  places: Bare[];
  outline: Places["outline"];
}

export async function gather(): Promise<Gathered> {
  const towns = townsOf(await read<Locality>("overture-localities")),
    parishes = await read<{ municipio: string; geometry: Geometry | null }>("dgt-caop-freguesias"),
    to = new Gatherer(towns, finder(parishes.map((row) => ({ polygons: polygonsOf(row.geometry), area: row.municipio }))));
  // One after the other, so that the file comes out in the same order every time.
  await beaches(to);
  await attractions(to);
  await museums(to, towns);
  await routes(to);
  return { towns, places: to.places, outline: await outline() };
}
