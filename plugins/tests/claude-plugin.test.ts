import { readFileSync } from "node:fs";
import { MCP_SERVER_NAME } from "@open-data-pt/api";
import { asObject, asString, parseJson, type JsonObject } from "@open-data-pt/contract";
import { describe, expect, it } from "vitest";

const ROOT = "plugins/open-data-pt";
const json = (path: string): JsonObject => asObject(parseJson(readFileSync(path, "utf8"))) ?? {};

describe("the Claude plugin", () => {
  it("connects to the one MCP server", () => {
    expect(json(`${ROOT}/.mcp.json`).mcpServers).toEqual({ "open-data-pt": { type: "http", url: "https://open-data.pt/mcp" } });
  });

  it("goes by the site's name and wears its mark", () => {
    const plugin = json(`${ROOT}/.claude-plugin/plugin.json`);
    expect(plugin.displayName).toBe(MCP_SERVER_NAME);
    expect(readFileSync(`${ROOT}/${asString(plugin.icon)}`, "utf8")).toBe(readFileSync("apps/site/public/favicon.svg", "utf8"));
  });
});
