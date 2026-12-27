import "@fontsource-variable/archivo/wdth.css";

/**
 * The credits page's list of sources. What each product is called, who it is attributed to and under
 * what licence are read from open-data.pt as the page opens, so they are never out of step with it.
 */

const API = "https://open-data.pt/api/products";

/** Every product the site draws from, with what it is used for. One the catalog does not carry yet is left out. */
const USES: [product: string, use: string][] = [
  ["ipma-forecast-daily", "A previsão para três dias nas capitais de distrito e nas ilhas."],
  ["ipma-warnings", "Os avisos meteorológicos."],
  ["ipma-stations-latest", "A última leitura de cada estação."],
  ["ipma-observations", "As últimas 24 horas de cada estação, hora a hora."],
  ["ipma-sea-forecast", "A previsão do estado do mar."],
  ["ipma-shellfish-restrictions", "As zonas de apanha de bivalves e as espécies interditas."],
  ["ipma-uv-index", "A previsão do índice ultravioleta."],
  ["ipma-fire-risk", "O perigo de incêndio rural por concelho."],
  ["ipma-earthquakes", "Os sismos dos últimos trinta dias."],
  ["ipma-lightning-discharges", "As descargas elétricas localizadas."],
  ["ipma-lightning-hourly", "As descargas por hora."],
  ["ipma-municipal-temperature", "A temperatura diária por concelho."],
  ["ipma-municipal-precipitation", "A chuva diária por concelho."],
  ["dgt-caop-trocos", "A linha de costa, a fronteira e os limites de distrito do mapa."],
  ["dgt-rgn-vertices-geodesicos", "Altitudes para o relevo do mapa."],
  ["dgt-serras-cumes-principais", "Altitudes dos cumes para o relevo do mapa."],
  ["lneg-pontos-de-agua", "Altitudes de poços e furos, para o fundo dos vales."],
  ["lneg-sondagens", "Altitudes de sondagens, para o fundo dos vales."],
  ["dgt-srup-rede-rodoviaria", "O traçado das estradas."],
  ["ipma-warning-areas", "Os contornos das áreas de aviso, e os das ilhas no mapa."],
  ["dgt-caop-municipios", "O nome e o centro de cada concelho."],
  ["eumetsat-mtg-active-fires", "Os fogos vistos por satélite, no mapa e no fumo que se vê no céu."],
  ["apa-river-water-bodies", "O traçado dos rios no mapa."],
  ["apa-public-lagoons", "O contorno das lagoas no mapa."],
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
    title: "Mosaico Sentinel-2 de maio de 2025",
    href: "https://ogcapi.dgterritorio.gov.pt/collections",
    attribution: "Direção-Geral do Território, com dados Copernicus Sentinel modificados",
    use: "A fotografia de satélite que cobre o continente.",
  },
  {
    title: "Carta de Ocupação do Solo Conjuntural de 2025",
    href: "https://ogcapi.dgterritorio.gov.pt/collections/COSc2025",
    attribution: "Direção-Geral do Território",
    use: "Onde há casas, floresta e água.",
  },
  {
    title: "Hipsometria",
    href: "https://ogcapi.dgterritorio.gov.pt/collections",
    attribution: "Direção-Geral do Território",
    use: "A altura e a sombra das encostas do continente.",
  },
];

function itemOf(title: Node, attribution: string, licence: string | Node, use: string): HTMLLIElement {
  const item = document.createElement("li");
  const name = document.createElement("b");
  name.append(title);
  item.append(name, line(attribution), line("Licença: ", licence), line(use));
  return item;
}

async function list(): Promise<void> {
  const target = document.getElementById("sources");
  if (target === null) return;
  const items = await Promise.all(
    USES.map(async ([slug, use]) => {
      const answer = await fetch(`${API}/${slug}`);
      if (!answer.ok) return undefined;
      // SAFETY: open-data.pt's product answer, of which these are the fields read.
      const product = (await answer.json()) as Product;
      const licence = product.licence.url === undefined ? product.licence.name : link(product.licence.url, product.licence.name);
      return itemOf(link(`https://open-data.pt/product/?slug=${product.slug}`, product.title), product.attribution, licence, use);
    }),
  );
  const others = ELSEWHERE.map(({ title, href, attribution, use }) =>
    itemOf(link(href, title), attribution, link("https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0"), use),
  );
  target.replaceChildren(...items.filter((item) => item !== undefined), ...others);
}

list().catch(() => {
  const target = document.getElementById("sources");
  if (target !== null) target.textContent = "Não foi possível ler as fontes em open-data.pt. A lista está em open-data.pt/catalog/.";
});
