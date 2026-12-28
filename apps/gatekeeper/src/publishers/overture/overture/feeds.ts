import type { FeedPolicy } from "#/index";

const MIB = 1024 * 1024;
const WEEK = 604_800;

/**
 * The terms every Overture feed is served under. Overture states ODbL for its transportation and divisions themes,
 * because both are made from OpenStreetMap, and asks for OpenStreetMap's credit beside its own.
 */
export const OVERTURE_TERMS = {
  licence: "odbl-1.0",
  attribution: "© OpenStreetMap contributors, Overture Maps Foundation",
  topics: ["mobility", "cities"],
} as const;

/**
 * Overture publishes a release a month, so a weekly run is two listings until there is a new one. `maxBytes` bounds the
 * lines Portugal's rows become; what is read from the bucket to find them has its own bound, in `overture.ts`. The
 * edits a month brings to a map are OpenStreetMap's to keep, so only the current release is served.
 */
export const OVERTURE_POLICY = {
  cadenceSeconds: WEEK,
  timeoutSeconds: 1_800,
  maxBytes: 96 * MIB,
  maxOutputBytes: 192 * MIB,
  maxRecords: 250_000,
  historyMode: "latest",
} as const satisfies FeedPolicy;

/** Two releases missed. */
export const OVERTURE_STALE_AFTER = 9 * WEEK;
