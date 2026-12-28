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
  slug: "overture-minor-roads-feed",
  title: "Minor roads of Portugal",
  description:
    "The minor public roads of the mainland, Madeira and the Azores that OpenStreetMap calls unclassified, those that reach the hamlets, farms and beaches the larger roads pass by, each segment drawn as it runs, with its name and number where it has them, its speed limit where someone has recorded it, and whether it is one way. The streets people live on are not here. Segments share a point where they meet the larger roads.",
  ...OVERTURE_TERMS,
  config: { feed: "roads", classes: "unclassified" },
  policy: OVERTURE_POLICY,
  staleAfterSeconds: OVERTURE_STALE_AFTER,
  /** Every week: whether there is a new release and, when there is, its rows that fall on Portugal. */
  fetch: ({ config, state, library, now, fetch }) => collectOvertureFeed(config, state, library.bucketOrigin, now(), fetch),
  transform: { normalizer: OVERTURE_NORMALIZER, streaming: (body, context) => OVERTURE_TRANSFORMER.transform(body, context) },
});
