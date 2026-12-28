import { defineFeed } from "#/catalog/define";
import { SNS_HOST, SNS_MONTHLY_SERIES } from "#/publishers/sns-transparencia/opendatasoft";
import { OPENDATASOFT_DEPLOYMENT, OPENDATASOFT_NORMALIZER, OPENDATASOFT_TRANSFORMER, OpendatasoftSource } from "#/formats/opendatasoft/index";

export const FEED = defineFeed(OPENDATASOFT_DEPLOYMENT, {
  slug: "sns-family-doctor-coverage-feed",
  title: "Family doctor coverage",
  description: "People registered at health centres and whether they have a family doctor, by month, local health unit (ULS) and nationality, since July 2026.",
  licence: "source-terms",
  attribution: "ACSS via SNS Transparência",
  topics: ["health"],
  config: { host: SNS_HOST, dataset: "inscritoscuidadosdesaudeprimarios", idFields: "periodo,uls,nacionalidade", orderBy: "periodo DESC,uls,nacionalidade", limit: "7500" },
  policy: SNS_MONTHLY_SERIES,
  staleAfterSeconds: 1_209_600,
  /** Once a week: SNS Transparência's `inscritoscuidadosdesaudeprimarios` dataset, up to 7500 records ordered by `periodo DESC,uls,nacionalidade`. */
  fetch: ({ config, validator, library, fetch }) => new OpendatasoftSource(library.hosts, fetch).collect(config, validator),
  /** Once, walking back: one older slice of `inscritoscuidadosdesaudeprimarios` at a time, by the time field the portal annotates, until it has nothing older. */
  backfill: ({ config, library, fetch }, cursor) => new OpendatasoftSource(library.hosts, fetch).collectHistory(config, cursor),
  /** The portal's metadata and records, into a table. */
  transform: { normalizer: OPENDATASOFT_NORMALIZER, streaming: (body, context) => OPENDATASOFT_TRANSFORMER.transform(body, context) },
});
