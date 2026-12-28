# Publishers

A **publisher** is who made the data — one key of
[the publisher folders](../../apps/gatekeeper/src/publishers/)
per institution or operator, never the portal the data was read from. The live list, with a page each,
is at [open-data.pt/publisher/](https://open-data.pt/publisher/).

This folder is for the knowledge that does not fit in the code: how a publisher's source is reached,
what had to be arranged with them, and what to expect when it breaks. **Most publishers need no page.**
Write one when reading their data takes something a reader of their feed files would not guess — a
credential, a proxy, an unusual cadence, a permission, a known habit of the source.

## Pages

| Publisher                                             | Why it has a page                                                              |
| ----------------------------------------------------- | ------------------------------------------------------------------------------ |
| [Metropolitano de Lisboa](metropolitano-de-lisboa.md) | OAuth credentials, a proxy their TLS chain forces on us, and code 404 at night |
| [Assembleia da República](assembleia-da-republica.md) | Refuses most requests since December 2026; 93 MB documents staged in R2        |
| [Carris Metropolitana](carris-metropolitana.md)       | Read through two libraries, and positions that must not become history         |
| [The Card4B MYINFO operators](card4b-operators.md)    | Four publishers on one platform, whose firewall refuses us since December 2026 |
| [APA](apa.md)                                         | Read through three libraries split so no value repeats, and a site with no API |
| [RIPE NCC](ripe-ncc.md)                               | Permission to republish RIPEstat, and a `sourceapp` they asked for             |
| [Banco de Portugal](banco-de-portugal.md)             | Behind their own Cloudflare, and paced so the morning burst is spread out      |
| [IPMA](ipma.md)                                       | Lightning read out of a web page, and a data site that refuses Cloudflare      |
| [EUMETSAT](eumetsat.md)                               | A Data Store account, and why not IPMA's mirror                                |
| [FCT \| FCCN](fccn.md)                                | An undocumented chart endpoint, and units without a stated meaning             |
| [ANACOM](anacom.md)                                   | Their terms' conditions; files rebuilt nightly, looked up by code              |
| [Ookla](ookla.md)                                     | Files bigger than a Worker, read by byte range; a non-commercial licence       |
| [Overture Maps](overture.md)                          | Portugal found in the world's roads, 650 MB of reads a month; share-alike      |
| [IGF](igf.md)                                         | Lists that name people, a sheet of 700 MB, and guarantees that are not money   |
| [IMPIC](impic.md)                                     | Contracts won by people, and a year of 700 MB                                  |
| [PeeringDB](peeringdb.md)                             | Permission to republish under their acceptable-use policy                      |
| [Câmara Municipal de Águeda](cm-agueda.md)            | Off: their portal refuses Cloudflare, and who to ask to lift it                |
| [Câmara Municipal de Oeiras](cm-oeiras.md)            | DiamWall exposes the portal but its WFS backend currently answers 503          |
| [Município de Mafra](cm-mafra.md)                     | Their server answers Cloudflare only from Lisbon since December 2026           |
| [Turismo de Portugal](turismo-de-portugal.md)         | ArcGIS Hub catalogue, a daily rebuild and contact/proprietor fields left out   |

## Writing one

Name the file for the publisher's key, so `publishers.ts` and the folder line up, and add it to the
table above. Keep it to what is true and checkable:

```markdown
# <Publisher name>

Who they are, in a line, and what we read from them.

## Source

Where the data lives, which library reads it, and which feeds.

## Access

Credentials, allowlists, proxies, rate limits — and where each one is declared. Never the secret itself.

## Quirks

What surprised us: encodings, clocks, caps, silent failures, and what the code does about them.

## Permission

What they were asked, what they answered, and when. A publisher held for permission (`enabled: false` in their folder's `index.ts`) belongs here too.
```

Their mark is separate: `logo.svg` or `logo.png` in [their folder](../../apps/gatekeeper/src/publishers/),
and `logo` in their `index.ts` names its extension. A publisher without one is shown their initials.
