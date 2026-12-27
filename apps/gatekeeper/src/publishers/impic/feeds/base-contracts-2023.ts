import { defineFeed } from "#/catalog/define";
import { UDATA_DEPLOYMENT, collectUdataFeed } from "#/formats/udata/index";
import { CONTRACTS_TRANSFORMER } from "#/publishers/impic/contracts";
import { IMPIC_ATTRIBUTION, contractsDescription, contractsPolicy } from "#/publishers/impic/terms";

export const FEED = defineFeed(UDATA_DEPLOYMENT, {
  slug: "base-contracts-2023-feed",
  title: "Public contracts of 2023",
  description: contractsDescription(2023),
  licence: "other-pd",
  attribution: IMPIC_ATTRIBUTION,
  topics: ["government"],
  config: {
    feed: "distribution",
    transformer: "impic-contracts",
    baseUrl: "https://dados.gov.pt",
    dataset: "66d72d488ca4b7cb2de28712",
    distributionId: "f487d3c7-27dc-4ca6-a4c7-652ad2a13bdf",
    format: "zip",
    productSlug: "base-contracts-2023",
    productTitle: "Public contracts of 2023",
  },
  policy: contractsPolicy(2_592_000),
  staleAfterSeconds: 7_776_000,
  /** Once a month: IMPIC's archive of 2023 on dados.gov.pt. */
  fetch: ({ config, state, library, fetch }) => collectUdataFeed(config, state, library.hosts, fetch),
  /** The archive's JSON, with IMPIC's own translator, into one record per contract and organisation that won it. */
  transform: {
    normalizer: { id: CONTRACTS_TRANSFORMER.id, version: CONTRACTS_TRANSFORMER.version },
    streaming: (body, context) => CONTRACTS_TRANSFORMER.transform(body, context),
  },
});
