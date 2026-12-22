# Assistant plugins

`open-data-pt/` is one plugin for two directories, which read different files:

| Read by | Files                                                                        |
| ------- | ---------------------------------------------------------------------------- |
| Claude  | `.claude-plugin/plugin.json`, `.mcp.json`, `skills/`, `README.md`, `LICENSE` |
| ChatGPT | `plugin.json`, `mcp.json`, `skills/`, `assets/`                              |

Both connect to `https://open-data.pt/mcp/tools`, the named read-only tools in
`apps/kernel/src/api/mcp-tools.ts`. `.claude-plugin/marketplace.json` at the root of the repository
lets Claude Code install the plugin straight from GitHub.

A release raises `version` in both manifests; a test holds them to the same name, version and server.
Claude's directory follows the repository. ChatGPT's takes a ZIP of its own files:

```bash
cd plugins/open-data-pt && zip -r /tmp/open-data-pt.zip plugin.json mcp.json skills assets README.md LICENSE
```

OpenAI checks that the domain is ours by reading a token at
`https://open-data.pt/.well-known/openai-apps-challenge`. Put the one its dashboard gives, and nothing
else, in `apps/site/public/.well-known/openai-apps-challenge` and deploy before pressing verify. The
token is public by design.
