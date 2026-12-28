import type { PublisherDefinition } from "#/catalog/define";
import { FEED as localities } from "./feeds/localities";
import { FEED as mainRoads } from "./feeds/main-roads";
import { FEED as minorRoads } from "./feeds/minor-roads";
import { FEED as secondaryRoads } from "./feeds/secondary-roads";
import { FEED as tertiaryRoads } from "./feeds/tertiary-roads";

export const PUBLISHER: PublisherDefinition = {
  name: "Overture Maps Foundation",
  url: "https://overturemaps.org/",
  // Their public bucket on S3, read anonymously by byte range.
  sources: ["overturemaps-us-west-2.s3.us-west-2.amazonaws.com"],
  feeds: [mainRoads, secondaryRoads, tertiaryRoads, minorRoads, localities],
};
