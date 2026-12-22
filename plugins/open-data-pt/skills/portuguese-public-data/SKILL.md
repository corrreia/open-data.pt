---
name: portuguese-public-data
description: Find and read Portuguese public data through the open-data.pt tools - weather and IPMA warnings, civil-protection occurrences and fires, metro, bus and train data, electricity and fuel prices, hospitals, statistics, air and water quality, administrative boundaries. Use for current or historical figures about Portugal, or Portuguese questions such as "avisos do IPMA", "próximo metro", "preço dos combustíveis", "ocorrências da proteção civil".
---

# Portuguese public data

The open-data.pt tools read datasets that Portuguese institutions and operators publish. They are read-only and need no account.

## Find the dataset

Call `find_datasets` with a few words. Titles are in English or Portuguese, so try the other language when nothing fits: "weather warnings", "gasóleo station prices", "Metro Lisboa waiting times". The `role` of a match says how to read it. `get_dataset` lists its fields when you need to filter or sort.

## Read it

- `time-series`: `read_series` for the latest values and to see which series there are, `summarize_series` for hours, days or months over a longer window.
- Every other role: `read_records`. Filter text fields with `where`, written exactly as the data writes them (`municipality:Lisboa`), or an area with `bbox`. For the cheapest, highest or latest, use `sortBy` rather than reading pages.
- `event-log`, for what happened in the past: `read_events` between two times.

Follow `nextCursor` until it is absent before saying that nothing matches: a filtered page can be empty and still have more to read. Ask for only the `fields` you need when an answer comes back short.

## Answer

- Credit the publisher with the `attribution` in the answer, and link the dataset's `page`.
- Say when the data is from, in Lisbon time. If `stale` is true, say that it may be out of date.
- Nothing here is authoritative. In an emergency, point to 112 and to the publisher's own channels.
- If no dataset has what the person needs, say so. New sources can be suggested at https://open-data.pt/contribute/.
