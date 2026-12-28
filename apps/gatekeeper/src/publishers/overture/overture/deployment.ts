import type { LibraryDeployment } from "#/index";
import { OVERTURE_BUCKET_ORIGIN } from "./bucket";
import { resolveOvertureFeed, type OvertureContext } from "./collector";
import { OVERTURE_FEEDS } from "./overture";

/**
 * Overture Maps' monthly Parquet files on S3, read by byte range. Reading every footer and unpacking the
 * columns of the row groups on Portugal kept a machine busy for about 19 s a roads feed, hence the CPU.
 */
export const OVERTURE_DEPLOYMENT: LibraryDeployment<{ readonly OVERTURE_BUCKET_ORIGIN: string }, OvertureContext> = {
  source: "overture",
  name: "Overture Maps' Parquet files on S3",
  publicFormat: "own-api",
  vars: { OVERTURE_BUCKET_ORIGIN },
  cpuMs: 120_000,
  library: (env) => ({
    kinds: Object.values(OVERTURE_FEEDS),
    resolve: resolveOvertureFeed,
    context: { bucketOrigin: env.OVERTURE_BUCKET_ORIGIN },
  }),
};
