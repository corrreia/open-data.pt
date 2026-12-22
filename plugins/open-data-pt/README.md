# open-data.pt

Ask about Portugal and get an answer from the data its institutions publish: IPMA weather and warnings, civil-protection occurrences and fires, metro, bus and train data, electricity and fuel prices, hospitals, statistics, air and water quality, and administrative boundaries. It is free, read-only, and needs no account or key.

## What is in it

- A connection to `https://open-data.pt/mcp`, a remote, read-only MCP server with two tools: `search`, over the API's description, and `execute`, which reads the API. The assistant writes a short program for each.
- A skill that says how to answer from the data and credit its publisher.

It runs nothing on your computer. Those programs run on open-data.pt's server, in a sandbox that reaches only its API, and are not stored. See the [privacy page](https://open-data.pt/privacy/) and the [terms of use](https://open-data.pt/aup/).

## Try

- Há avisos meteorológicos do IPMA para hoje?
- Onde está o gasóleo simples mais barato em Lisboa?
- How much electricity did Portugal import last month?

## Install in Claude Code

```
/plugin marketplace add corrreia/open-data.pt
/plugin install open-data-pt@open-data-pt
```

The data belongs to its publishers and comes under their licences, which each answer names. The code is MIT.
