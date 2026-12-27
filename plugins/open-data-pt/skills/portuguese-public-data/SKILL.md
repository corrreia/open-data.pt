---
name: portuguese-public-data
description: Find and read Portuguese public data through the open-data.pt tools - weather and IPMA warnings, civil-protection occurrences and fires, metro, bus and train data, electricity and fuel prices, hospitals, statistics, air and water quality, administrative boundaries. Use for current or historical figures about Portugal, or Portuguese questions such as "avisos do IPMA", "próximo metro", "preço dos combustíveis", "ocorrências da proteção civil".
---

# Portuguese public data

The open-data.pt tools read datasets that Portuguese institutions and operators publish. They are read-only and need no account.

## Read it

- `execute` runs a short program against the API and its description is the full guide: how to list the datasets, which path reads each `role`, filters, paging and history. `search` looks up an endpoint's parameters when that is not enough.
- Filter the dataset list inside the program and return only the matches. Titles are in English or Portuguese, so try both: "weather warnings", "gasóleo station prices", "Metro Lisboa waiting times".
- Sort, count and pick fields in the program too, and return only what the answer needs.
- Follow `nextCursor` until it is absent before saying that nothing matches.

## Answer

- Credit the publisher with the dataset's `attribution`, and link its page: `https://open-data.pt/product/?slug={slug}`.
- Say when the data is from, in Lisbon time. If `stale` is true, say that it may be out of date.
- Nothing here is authoritative. In an emergency, point to 112 and to the publisher's own channels.
- If no dataset has what the person needs, say so. New sources can be suggested at https://open-data.pt/contribute/.
