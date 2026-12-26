import { defineFeed } from "#/catalog/define";
import { UDATA_DEPLOYMENT, collectUdataFeed } from "#/formats/udata/index";
import { SUBSIDIES_TRANSFORMER } from "#/publishers/igf/subsidies";
import { IGF_ATTRIBUTION, SUBSIDIES_POLICY, subsidiesDescription } from "#/publishers/igf/terms";

export const FEED = defineFeed(UDATA_DEPLOYMENT, {
  slug: "igf-public-subsidies-2023-feed",
  title: "Public subsidies in 2023",
  description: subsidiesDescription(2023),
  licence: "other-pd",
  attribution: IGF_ATTRIBUTION,
  topics: ["government", "society"],
  config: {
    feed: "distribution",
    transformer: "igf-subsidies",
    baseUrl: "https://dados.gov.pt",
    dataset: "660bcb62ae9f870868b60608",
    distributionId: "3a55c1f8-8c85-4d59-8545-843b78d12048",
    format: "ods",
    productSlug: "igf-public-subsidies-2023",
  },
  policy: SUBSIDIES_POLICY,
  staleAfterSeconds: 7_776_000,
  /** Once a month: IGF's list for 2023 on dados.gov.pt. */
  fetch: ({ config, state, library, fetch }) => collectUdataFeed(config, state, library.hosts, fetch),
  /** The spreadsheet, with IGF's own translator, into one record per subsidy to an organisation. */
  transform: {
    normalizer: { id: SUBSIDIES_TRANSFORMER.id, version: SUBSIDIES_TRANSFORMER.version },
    streaming: (body, context) => SUBSIDIES_TRANSFORMER.transform(body, context),
  },
});
