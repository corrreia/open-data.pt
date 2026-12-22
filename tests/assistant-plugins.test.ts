import { readFileSync } from "node:fs";
import { asObject, asString, parseJson, type JsonObject } from "@open-data-pt/contract";
import { describe, expect, it } from "vitest";

const ROOT = "plugins/open-data-pt";
const json = (path: string): JsonObject => asObject(parseJson(readFileSync(path, "utf8"))) ?? {};

/** Where a plugin's one MCP server is. */
function serverUrl(path: string): string | undefined {
  const servers = Object.values(asObject(json(path).mcpServers) ?? {});
  expect(servers).toHaveLength(1);
  return asString(asObject(servers[0])?.url);
}

describe("the assistants' plugin", () => {
  it("says the same to both directories", () => {
    const claude = json(`${ROOT}/.claude-plugin/plugin.json`);
    const chatgpt = json(`${ROOT}/plugin.json`);
    for (const field of ["name", "version", "description", "author", "license"]) expect(chatgpt[field], field).toEqual(claude[field]);
    expect(serverUrl(`${ROOT}/.mcp.json`)).toBe("https://open-data.pt/mcp/tools");
    expect(serverUrl(`${ROOT}/mcp.json`)).toBe("https://open-data.pt/mcp/tools");
  });

  it("goes by the site's name and wears its mark in both", () => {
    const claude = json(`${ROOT}/.claude-plugin/plugin.json`);
    const listing = asObject(asObject(asObject(json(`${ROOT}/plugin.json`).extensions)?.["com.openai"])?.interface) ?? {};
    expect([claude.displayName, listing.displayName]).toEqual(["open-data.pt", "open-data.pt"]);
    for (const icon of [claude.icon, listing.logo, listing.composerIcon]) {
      expect(readFileSync(`${ROOT}/${asString(icon)}`, "utf8")).toBe(readFileSync("apps/site/public/favicon.svg", "utf8"));
    }
  });

  it("keeps the listing within ChatGPT's limits", () => {
    const listing = asObject(asObject(asObject(json(`${ROOT}/plugin.json`).extensions)?.["com.openai"])?.interface) ?? {};
    expect(asString(listing.displayName)?.length).toBeLessThanOrEqual(30);
    expect(asString(listing.shortDescription)?.length).toBeLessThanOrEqual(30);
    const prompts = Array.isArray(listing.defaultPrompt) ? listing.defaultPrompt : [];
    expect(prompts.length).toBeLessThanOrEqual(3);
    for (const prompt of prompts) expect(asString(prompt)?.length).toBeLessThanOrEqual(128);
  });
});
