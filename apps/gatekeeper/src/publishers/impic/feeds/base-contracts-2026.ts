import { defineFeed } from "#/catalog/define";
import { UDATA_DEPLOYMENT, collectUdataFeed } from "#/formats/udata/index";
import { CONTRACTS_TRANSFORMER } from "#/publishers/impic/contracts";
import { IMPIC_ATTRIBUTION, contractsDescription, contractsPolicy } from "#/publishers/impic/terms";

export const FEED = defineFeed(UDATA_DEPLOYMENT, {
  slug: "base-contracts-2026-feed",
  title: "Public contracts of 2026",
  description: contractsDescription(2026),
  licence: "other-pd",
  attribution: IMPIC_ATTRIBUTION,
  topics: ["government"],
  config: {
    feed: "distribution",
    transformer: "impic-contracts",
    baseUrl: "https://dados.gov.pt",
    dataset: "66d72d488ca4b7cb2de28712",
    distributionId: "dc5d0543-6e01-4f7e-8709-bf3815812a08",
    format: "zip",
    productSlug: "base-contracts-2026",
    productTitle: "Public contracts of 2026",
  },
  policy: contractsPolicy(604_800),
  staleAfterSeconds: 1_814_400,
  /** Once a week: IMPIC's archive of 2026 on dados.gov.pt. */
  fetch: ({ config, state, library, fetch }) => collectUdataFeed(config, state, library.hosts, fetch),
  /** The archive's JSON, with IMPIC's own translator, into one record per contract and organisation that won it. */
  transform: {
    normalizer: { id: CONTRACTS_TRANSFORMER.id, version: CONTRACTS_TRANSFORMER.version },
    streaming: (body, context) => CONTRACTS_TRANSFORMER.transform(body, context),
  },
});
