import type { FeedPolicy } from "#/catalog/define";

const MIB = 1024 * 1024;

/** Terms every SIGTUR Open Data feed states for itself through this shared value. */
export const TOURISM_TERMS = {
  licence: "cc-by-4.0",
  attribution: "Turismo de Portugal, I.P.",
} as const;

/** Most Turismo de Portugal layers are national registers below a few thousand rows. */
export const TOURISM_REFERENCE_POLICY: FeedPolicy = {
  cadenceSeconds: 86_400,
  timeoutSeconds: 120,
  maxBytes: 16 * MIB,
  maxOutputBytes: 64 * MIB,
  maxRecords: 20_000,
  historyMode: "changes",
};

/** The larger tourism registries: agencies, operators, establishments and planning cases. */
export const TOURISM_REGISTRY_POLICY: FeedPolicy = {
  cadenceSeconds: 86_400,
  timeoutSeconds: 240,
  maxBytes: 64 * MIB,
  maxOutputBytes: 192 * MIB,
  maxRecords: 30_000,
  historyMode: "changes",
};

/** The national local-accommodation register, currently about 112,000 establishments. */
export const LOCAL_ACCOMMODATION_POLICY: FeedPolicy = {
  cadenceSeconds: 86_400,
  timeoutSeconds: 600,
  maxBytes: 128 * MIB,
  maxOutputBytes: 192 * MIB,
  maxRecords: 150_000,
  historyMode: "changes",
};
