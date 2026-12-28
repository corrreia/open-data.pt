import { resolveFeed, type ResolvedFeed, type SourceConfig } from "#/index";
import { OVERTURE_FEEDS, validateOvertureFeedConfig } from "./overture";
import { OvertureTransformer } from "./transform";

/** What an Overture feed's functions are handed when they run: the bucket's origin. */
export interface OvertureContext {
  bucketOrigin: string;
}

/** The translator from Overture's rows of Portugal into a table; every Overture feed uses it. */
export const OVERTURE_TRANSFORMER = new OvertureTransformer();

/** The normalizer an Overture feed's collection is stamped with: the translator's name and version. */
export const OVERTURE_NORMALIZER = { id: OVERTURE_TRANSFORMER.id, version: OVERTURE_TRANSFORMER.version };

export function resolveOvertureFeed(config: SourceConfig): Promise<ResolvedFeed> {
  return resolveFeed(config, { library: "overture", kinds: OVERTURE_FEEDS, validate: validateOvertureFeedConfig });
}
