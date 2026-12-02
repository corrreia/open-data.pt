import { defineFeed } from "#/catalog/define";
import { OGC_DEPLOYMENT, OGC_NORMALIZER, OGC_TRANSFORMER, collectOgcFeed } from "#/formats/ogc/index";
import { WEEK, measuredCollection } from "#/formats/ogc/feeds";
import { DGT_HOST } from "#/publishers/dgt/ogc";

export const FEED = defineFeed(OGC_DEPLOYMENT, {
  slug: "dgt-srup-rede-eletrica-feed",
  title: "Electricity grid easements",
  description:
    "The 2,456 stretches of the national electricity grid carrying an easement in mainland Portugal, each drawn as it runs, sorted by voltage, with the decree behind it and the municipality it crosses.",
  licence: "cc-by-4.0",
  attribution: "Direção-Geral do Território — Servidões e Restrições de Utilidade Pública",
  topics: ["energy", "government"],
  config: {
    host: DGT_HOST,
    collection: "srup_rede_eletrica",
    geometry: "include",
    // DGT now refuses offsets at 1,000; walk by its increasing source identity instead.
    cursorField: "fid",
    pageSize: "500",
    maxPages: "7",
  },
  policy: measuredCollection({ source: 43, output: 11, largestRow: 64 }, WEEK),
  staleAfterSeconds: 2 * WEEK,
  /** Every week: the srup_rede_eletrica layer walked page by page from DGT's OGC API, every feature with its outline. */
  fetch: ({ config, library, fetch }) => collectOgcFeed(config, library.hosts, fetch),
  /** The service's pages, streamed, into one table of the layer's features. */
  transform: { normalizer: OGC_NORMALIZER, streaming: (body, context) => OGC_TRANSFORMER.transform(body, context) },
});
