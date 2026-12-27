# Assistant plugins

`open-data-pt/` is the Claude plugin: the MCP server at `https://open-data.pt/mcp`
(`apps/kernel/src/api/mcp.ts`), and a skill that says how to answer from the data. Claude's directory
follows this repository, and `.claude-plugin/marketplace.json` at its root lets Claude Code install the
plugin straight from GitHub. A release raises `version` in `plugin.json`.

There is no ChatGPT package. OpenAI's directory wants every operation as a tool of its own and refuses
a generic executor ([guideline 6.2](https://developers.openai.com/plugins/plugin-guidelines)), which is
what Code Mode is. In ChatGPT, people add the server by its address.
