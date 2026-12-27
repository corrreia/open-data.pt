import "@fontsource-variable/archivo/wdth.css";
import { say } from "./language.ts";

/**
 * The credits page's list of sources. What each product is called, who it is attributed to and under
 * what licence are read from open-data.pt as the page opens, so they are never out of step with it.
 */

const API = "https://open-data.pt/api/products";

/** Every product the site draws from, with what it is used for. One the catalog does not carry yet is left out. */
const USES: [product: string, use: string][] = [
  ["ipma-forecast-daily", say("A previsão para três dias nas capitais de distrito e nas ilhas.", "The three-day forecast for the district capitals and the islands.")],
  ["ipma-warnings", say("Os avisos meteorológicos.", "The weather warnings.")],
  ["ipma-stations-latest", say("A última leitura de cada estação.", "Each station's latest reading.")],
  ["ipma-observations", say("As últimas 24 horas de cada estação, hora a hora.", "Each station's last 24 hours, hour by hour.")],
  ["ipma-sea-forecast", say("A previsão do estado do mar.", "The forecast of the state of the sea.")],
  ["ipma-shellfish-restrictions", say("As zonas de apanha de bivalves e as espécies interditas.", "The shellfish gathering areas and the species forbidden in them.")],
  ["ipma-uv-index", say("A previsão do índice ultravioleta.", "The UV index forecast.")],
  ["ipma-fire-risk", say("O perigo de incêndio rural por concelho.", "Rural fire danger by municipality.")],
  ["ipma-earthquakes", say("Os sismos dos últimos trinta dias.", "The earthquakes of the last thirty days.")],
  ["ipma-lightning-discharges", say("As descargas elétricas localizadas.", "The lightning located.")],
  ["ipma-lightning-hourly", say("As descargas por hora.", "Lightning by the hour.")],
  ["ipma-municipal-temperature", say("A temperatura diária por concelho.", "Daily temperature by municipality.")],
  ["ipma-municipal-precipitation", say("A chuva diária por concelho.", "Daily rain by municipality.")],
  ["dgt-caop-trocos", say("A linha de costa, a fronteira e os limites de distrito do mapa.", "The coastline, the border and the district boundaries on the map.")],
  ["dgt-rgn-vertices-geodesicos", say("Altitudes para o relevo do mapa.", "Heights for the map's relief.")],
  ["dgt-serras-cumes-principais", say("Altitudes dos cumes para o relevo do mapa.", "Summit heights for the map's relief.")],
  ["lneg-pontos-de-agua", say("Altitudes de poços e furos, para o fundo dos vales.", "Heights of wells and boreholes, for the valley floors.")],
  ["lneg-sondagens", say("Altitudes de sondagens, para o fundo dos vales.", "Heights of drillings, for the valley floors.")],
  ["dgt-srup-rede-rodoviaria", say("O traçado das estradas.", "The course of the roads.")],
  ["ipma-warning-areas", say("Os contornos das áreas de aviso, e os das ilhas no mapa.", "The outlines of the warning areas, and of the islands on the map.")],
  ["dgt-caop-municipios", say("O nome e o centro de cada concelho.", "The name and centre of each municipality.")],
  ["eumetsat-mtg-active-fires", say("Os fogos vistos por satélite, no mapa e no fumo que se vê no céu.", "The fires seen by satellite, on the map and in the smoke in the sky.")],
  ["apa-river-water-bodies", say("O traçado dos rios no mapa.", "The course of the rivers on the map.")],
  ["apa-public-lagoons", say("O contorno das lagoas no mapa.", "The outline of the lagoons on the map.")],
];

interface Product {
  slug: string;
  title: string;
  attribution: string;
  licence: { name: string; url?: string };
}

function link(href: string, text: string): HTMLAnchorElement {
  return Object.assign(document.createElement("a"), { href, textContent: text });
}

function line(...parts: (string | Node)[]): HTMLSpanElement {
  const span = document.createElement("span");
  span.append(...parts);
  return span;
}

/** What does not come through open-data.pt: pictures too large for it, read once from who makes them. */
const ELSEWHERE: { title: string; href: string; attribution: string; use: string }[] = [
  {
    title: say("Mosaico Sentinel-2 de maio de 2025", "Sentinel-2 mosaic of May 2025"),
    href: "https://ogcapi.dgterritorio.gov.pt/collections",
    attribution: say("Direção-Geral do Território, com dados Copernicus Sentinel modificados", "Direção-Geral do Território, with modified Copernicus Sentinel data"),
    use: say("A fotografia de satélite que cobre o continente.", "The satellite photograph that covers the mainland."),
  },
  {
    title: say("Carta de Ocupação do Solo Conjuntural de 2025", "Land-cover map of 2025 (COSc)"),
    href: "https://ogcapi.dgterritorio.gov.pt/collections/COSc2025",
    attribution: "Direção-Geral do Território",
    use: say("Onde há casas, floresta e água.", "Where there are houses, woods and water."),
  },
  {
    title: say("Hipsometria", "Relief map (Hipsometria)"),
    href: "https://ogcapi.dgterritorio.gov.pt/collections",
    attribution: "Direção-Geral do Território",
    use: say("A altura e a sombra das encostas do continente.", "The height and shading of the mainland's slopes."),
  },
];

function itemOf(title: Node, attribution: string, licence: string | Node, use: string): HTMLLIElement {
  const item = document.createElement("li");
  const name = document.createElement("b");
  name.append(title);
  item.append(name, line(attribution), line(say("Licença: ", "Licence: "), licence), line(use));
  return item;
}

async function read([slug, use]: [product: string, use: string]): Promise<HTMLLIElement | undefined> {
  const answer = await fetch(`${API}/${slug}`);
  if (!answer.ok) return undefined;
  // SAFETY: open-data.pt's product answer, of which these are the fields read.
  const product = (await answer.json()) as Product;
  const licence = product.licence.url === undefined ? product.licence.name : link(product.licence.url, product.licence.name);
  return itemOf(link(`https://open-data.pt/product/?slug=${product.slug}`, product.title), product.attribution, licence, use);
}

/** Lists what could be read, and says so when some of it could not. What does not come through open-data.pt is listed either way. */
async function list(target: HTMLElement): Promise<void> {
  const answers = await Promise.allSettled(USES.map(read));
  const items = answers.flatMap((each) => (each.status === "fulfilled" && each.value !== undefined ? [each.value] : []));
  if (answers.some((each) => each.status === "rejected")) {
    const missing = document.createElement("li");
    missing.textContent = say(
      "Não foi possível ler todas as fontes em open-data.pt. A lista está em open-data.pt/catalog/.",
      "Not every source could be read from open-data.pt. They are listed at open-data.pt/catalog/.",
    );
    items.push(missing);
  }
  const others = ELSEWHERE.map(({ title, href, attribution, use }) =>
    itemOf(link(href, title), attribution, link("https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0"), use),
  );
  target.replaceChildren(...items, ...others);
}

const sources = document.getElementById("sources");
if (sources !== null) void list(sources);
