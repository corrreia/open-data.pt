import { defineFeed } from "#/catalog/define";
import { UDATA_DEPLOYMENT, collectUdataFeed } from "#/formats/udata/index";
import { SUBSIDIES_TRANSFORMER } from "#/publishers/igf/subsidies";
import { IGF_ATTRIBUTION, SUBSIDIES_POLICY, subsidiesDescription } from "#/publishers/igf/terms";

export const FEED = defineFeed(UDATA_DEPLOYMENT, {
  slug: "igf-public-subsidies-2025-feed",
  title: "Public subsidies in 2025",
  description: subsidiesDescription(2025),
  licence: "other-pd",
  attribution: IGF_ATTRIBUTION,
  topics: ["government", "society"],
  config: {
    feed: "distribution",
    transformer: "igf-subsidies",
    baseUrl: "https://dados.gov.pt",
    dataset: "69a57e43f4f618774fc52701",
    distributionId: "8736ec8f-d555-4b9b-b10f-b395f9e3476a",
    format: "ods",
    productSlug: "igf-public-subsidies-2025",
  },
  policy: SUBSIDIES_POLICY,
  staleAfterSeconds: 7_776_000,
  /** Once a month: IGF's list for 2025 on dados.gov.pt. */
  fetch: ({ config, state, library, fetch }) => collectUdataFeed(config, state, library.hosts, fetch),
  /** The spreadsheet, with IGF's own translator, into one record per subsidy to an organisation. */
  transform: {
    normalizer: { id: SUBSIDIES_TRANSFORMER.id, version: SUBSIDIES_TRANSFORMER.version },
    streaming: (body, context) => SUBSIDIES_TRANSFORMER.transform(body, context),
  },
});
