import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** The sites with a Worker of their own in front of their files. */
const SITES = readdirSync("apps", { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !["kernel", "gatekeeper", "site"].includes(entry.name))
  .map((entry) => entry.name);

describe("robots.txt", () => {
  it.each(SITES)("%s has one, sent as the file it is: its Worker would answer with a page", (site) => {
    expect(readFileSync(`apps/${site}/public/robots.txt`, "utf8")).toContain("User-agent: *");
    const config = readFileSync(`apps/${site}/wrangler.jsonc`, "utf8");
    expect(config).toMatch(/"run_worker_first": \[.*"!\/(\*|robots)\.txt"/u);
  });
});
