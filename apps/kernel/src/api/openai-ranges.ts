/**
 * Where ChatGPT calls MCP servers from: about 400 small ranges that OpenAI
 * publishes and changes every few days, so they are read rather than written
 * here (https://developers.openai.com/api/docs/guides/ip-addresses).
 */
import { asArray, asObject, asString, parseJson } from "@open-data-pt/contract";

const RANGES_URL = "https://openai.com/chatgpt-connectors.json";
/** How long one reading serves, in the edge cache and in this isolate. */
const KEEP_SECONDS = 6 * 3600;
/** How long before trying again when a reading fails or never ends. */
const RETRY_SECONDS = 300;
const TIMEOUT_MS = 2_000;

export interface OpenAiRanges {
  /** The ranges as CIDR text; the last ones read, or none, when OpenAI does not answer. */
  current: () => Promise<readonly string[]>;
}

export function openAiRanges(fetcher: typeof fetch, now: () => number = Date.now): OpenAiRanges {
  let known: readonly string[] = [];
  let readAgainAt = 0;
  return {
    current: async () => {
      if (now() < readAgainAt) return known;
      // Claimed before reading, so one caller reads and the others go on with the last list: a Worker's requests cannot wait on each other's fetches.
      readAgainAt = now() + RETRY_SECONDS * 1000;
      try {
        known = await readRanges(fetcher);
        readAgainAt = now() + KEEP_SECONDS * 1000;
      } catch (error) {
        console.error(JSON.stringify({ event: "openai_ranges_failed", error: error instanceof Error ? error.message : String(error) }));
      }
      return known;
    },
  };
}

async function readRanges(fetcher: typeof fetch): Promise<string[]> {
  const response = await fetcher(RANGES_URL, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": KEEP_SECONDS, "300-599": 0 } },
  });
  if (!response.ok) throw new Error(`${RANGES_URL} answered ${response.status}`);
  const prefixes = asArray(asObject(parseJson(await response.text()))?.prefixes) ?? [];
  const ranges = prefixes.flatMap((prefix) => {
    const entry = asObject(prefix);
    const range = asString(entry?.ipv4Prefix) ?? asString(entry?.ipv6Prefix);
    return range === undefined ? [] : [range];
  });
  if (ranges.length === 0) throw new Error(`${RANGES_URL} lists no ranges`);
  return ranges;
}
