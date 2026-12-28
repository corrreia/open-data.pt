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
  slug: "overture-main-roads-feed",
  title: "Main roads of Portugal",
  description:
    "The motorways, trunk roads and primary roads of the mainland, Madeira and the Azores, slip roads included, each segment drawn as it runs: its name and number (A 1, IC 2, EN 125), its class, its speed limit where someone has recorded it, and whether it is one way. Segments share a point where they meet, so together with the secondary, tertiary and minor roads they make a network a route can be worked out on.",
  ...OVERTURE_TERMS,
  config: { feed: "roads", classes: "motorway,trunk,primary" },
  policy: OVERTURE_POLICY,
  staleAfterSeconds: OVERTURE_STALE_AFTER,
  /** Every week: whether there is a new release and, when there is, its rows that fall on Portugal. */
  fetch: ({ config, state, library, now, fetch }) => collectOvertureFeed(config, state, library.bucketOrigin, now(), fetch),
  transform: { normalizer: OVERTURE_NORMALIZER, streaming: (body, context) => OVERTURE_TRANSFORMER.transform(body, context) },
});
