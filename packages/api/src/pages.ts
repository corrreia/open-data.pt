/**
 * The site's pages: one HTML shell serves them all, so each page's title and description live here,
 * where the kernel writes them into the shell it serves and the site sets them as it opens a page in place.
 */
export interface SitePage {
  path: string;
  /** The document title: the page's own name, then the site's. */
  title: string;
  description: string;
  /** The same in European Portuguese, for the page under /pt/. */
  pt: { title: string; description: string };
}

export const SITE_PAGES: readonly SitePage[] = [
  {
    path: "/",
    title: "open-data.pt",
    description: "Portuguese public data from the institutions that publish it, collected in one place and served through a free, keyless API.",
    pt: {
      title: "open-data.pt",
      description: "Dados públicos portugueses, das instituições que os publicam, reunidos num só lugar e servidos por uma API gratuita e sem chave.",
    },
  },
  {
    path: "/catalog/",
    title: "Catalog · open-data.pt",
    description: "Every dataset open-data.pt collects, filterable by topic, publisher, kind of data, update frequency and format.",
    pt: {
      title: "Catálogo · open-data.pt",
      description: "Todos os conjuntos de dados que o open-data.pt recolhe, filtráveis por tema, entidade publicadora, tipo de dados, frequência de atualização e formato.",
    },
  },
  {
    path: "/publisher/",
    title: "Publishers · open-data.pt",
    description: "The institutions and operators whose public data open-data.pt collects, and what each of them publishes.",
    pt: {
      title: "Entidades publicadoras · open-data.pt",
      description: "As instituições e os operadores cujos dados públicos o open-data.pt recolhe, e o que cada um publica.",
    },
  },
  {
    path: "/licence/",
    title: "Licences · open-data.pt",
    description: "The terms each dataset on open-data.pt is served under, as its publisher states them, and every dataset under each.",
    pt: {
      title: "Licenças · open-data.pt",
      description: "Os termos em que cada conjunto de dados do open-data.pt é servido, tal como a entidade publicadora os declara, e todos os conjuntos de dados em cada um.",
    },
  },
  {
    path: "/product/",
    title: "Dataset · open-data.pt",
    description: "One dataset table on open-data.pt: its records, map or chart, schema, history and where it comes from.",
    pt: {
      title: "Conjunto de dados · open-data.pt",
      description: "Uma tabela de dados do open-data.pt: os registos, o mapa ou o gráfico, o esquema, o histórico e a origem.",
    },
  },
  {
    path: "/start/",
    title: "Start here · open-data.pt",
    description: "How to use open-data.pt: a free, keyless JSON API over Portuguese public data.",
    pt: {
      title: "Começar · open-data.pt",
      description: "Como usar o open-data.pt: uma API JSON gratuita e sem chave sobre dados públicos portugueses.",
    },
  },
  {
    path: "/status/",
    title: "Status · open-data.pt",
    description: "Hourly collection history for open-data.pt datasets over the last 3 days.",
    pt: {
      title: "Estado · open-data.pt",
      description: "O histórico horário da recolha dos conjuntos de dados do open-data.pt nos últimos 3 dias.",
    },
  },
  {
    path: "/analytics/",
    title: "Analytics · open-data.pt",
    description: "How open-data.pt is used: requests to the website, the API and the MCP server, by client, dataset and country. No cookies, no IP addresses.",
    pt: {
      title: "Estatísticas · open-data.pt",
      description: "Como o open-data.pt é usado: pedidos ao site, à API e ao servidor MCP, por cliente, conjunto de dados e país. Sem cookies e sem endereços IP.",
    },
  },
  {
    path: "/operations/",
    title: "Operations · open-data.pt",
    description: "Every feed, every run, the rules they follow and the resources open-data.pt consumes.",
    pt: {
      title: "Operações · open-data.pt",
      description: "Todas as fontes, todas as recolhas, as regras que seguem e os recursos que o open-data.pt consome.",
    },
  },
  {
    path: "/contribute/",
    title: "Contribute · open-data.pt",
    description: "How to help open-data.pt: suggest a source, add a dataset, or report one that is broken. The code is open source.",
    pt: {
      title: "Contribuir · open-data.pt",
      description: "Como ajudar o open-data.pt: sugerir uma fonte, acrescentar um conjunto de dados ou avisar de um que esteja avariado. O código é aberto.",
    },
  },
  {
    path: "/aup/",
    title: "Acceptable use · open-data.pt",
    description: "What you may do with the data open-data.pt republishes, what we ask of API users, and how a publisher reaches us to correct a licence or ask for removal.",
    pt: {
      title: "Utilização aceitável · open-data.pt",
      description:
        "O que pode fazer com os dados que o open-data.pt republica, o que pedimos a quem usa a API e como uma entidade publicadora nos contacta para corrigir uma licença ou pedir a remoção.",
    },
  },
  {
    path: "/privacy/",
    title: "Privacy · open-data.pt",
    description: "What open-data.pt handles when you use the website, the API, or its tools inside an assistant such as Claude or ChatGPT, for how long, and who to ask.",
    pt: {
      title: "Privacidade · open-data.pt",
      description:
        "O que o open-data.pt trata quando usa o site, a API ou as suas ferramentas num assistente como o Claude ou o ChatGPT, durante quanto tempo, e a quem perguntar.",
    },
  },
];

/** "/catalog/index.html" is the same page as "/catalog/". */
export const pagePath = (pathname: string) => pathname.replace(/index\.html$/, "");

/** The page at a path, or undefined for a path that is not one of the site's pages. */
export const sitePageAt = (pathname: string): SitePage | undefined => SITE_PAGES.find((page) => page.path === pagePath(pathname));
