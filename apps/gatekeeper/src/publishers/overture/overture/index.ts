/** Overture Maps: its monthly Parquet files on S3, read by byte range for Portugal's roads and localities alone. */
export { OVERTURE_BUCKET_ORIGIN } from "./bucket";
export { OVERTURE_NORMALIZER, OVERTURE_TRANSFORMER, type OvertureContext } from "./collector";
export { OVERTURE_DEPLOYMENT } from "./deployment";
export { OVERTURE_POLICY, OVERTURE_STALE_AFTER, OVERTURE_TERMS } from "./feeds";
export { collectOvertureFeed } from "./overture";
