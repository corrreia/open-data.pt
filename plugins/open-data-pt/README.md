# open-data.pt

Ask about Portugal and get an answer from the data its institutions publish: IPMA weather and warnings, civil-protection occurrences and fires, metro, bus and train data, electricity and fuel prices, hospitals, statistics, air and water quality, and administrative boundaries. It is free, read-only, and needs no account or key.

## What is in it

- A connection to `https://open-data.pt/mcp/tools`, a remote MCP server with six read-only tools: `find_datasets`, `get_dataset`, `read_records`, `read_series`, `summarize_series` and `read_events`.
- A skill that says how to choose a dataset, read it, and credit its publisher.

It runs nothing on your computer. The assistant sends the server only what a tool needs, such as search words, a dataset and filters. See the [privacy page](https://open-data.pt/privacy/) and the [terms of use](https://open-data.pt/aup/).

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
