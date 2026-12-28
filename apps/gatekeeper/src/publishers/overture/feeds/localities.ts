import { defineFeed } from "#/catalog/define";
import {
  OVERTURE_DEPLOYMENT,
  OVERTURE_NORMALIZER,
  OVERTURE_POLICY,
  OVERTURE_STALE_AFTER,
  OVERTURE_TERMS,
  OVERTURE_TRANSFORMER,
  collectOvertureFeed,
} from "#/publishers/overture/overture/index";

export const FEED = defineFeed(OVERTURE_DEPLOYMENT, {
  slug: "overture-localities-feed",
  title: "Cities, towns and villages of Portugal",
  description:
    "Every city, town, village, hamlet and neighbourhood OpenStreetMap names in Portugal, at the point where it is, with the municipality and district it belongs to and its population where someone has recorded it. The 308 seats of municipalities are marked, which places each municipality at its town and not at the middle of its outline.",
  ...OVERTURE_TERMS,
  config: { feed: "localities" },
  policy: OVERTURE_POLICY,
  staleAfterSeconds: OVERTURE_STALE_AFTER,
  /** Every week: whether there is a new release and, when there is, its rows that fall on Portugal. */
  fetch: ({ config, state, library, now, fetch }) => collectOvertureFeed(config, state, library.bucketOrigin, now(), fetch),
  transform: { normalizer: OVERTURE_NORMALIZER, streaming: (body, context) => OVERTURE_TRANSFORMER.transform(body, context) },
});
