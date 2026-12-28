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
  slug: "overture-tertiary-roads-feed",
  title: "Tertiary roads of Portugal",
  description:
    "The tertiary roads of the mainland, Madeira and the Azores, those that join villages to the wider network and carry the through traffic of towns, each segment drawn as it runs, with its name and number, its speed limit where someone has recorded it, and whether it is one way. Segments share a point where they meet the main, secondary and minor roads.",
  ...OVERTURE_TERMS,
  config: { feed: "roads", classes: "tertiary" },
  policy: OVERTURE_POLICY,
  staleAfterSeconds: OVERTURE_STALE_AFTER,
  /** Every week: whether there is a new release and, when there is, its rows that fall on Portugal. */
  fetch: ({ config, state, library, now, fetch }) => collectOvertureFeed(config, state, library.bucketOrigin, now(), fetch),
  transform: { normalizer: OVERTURE_NORMALIZER, streaming: (body, context) => OVERTURE_TRANSFORMER.transform(body, context) },
});
