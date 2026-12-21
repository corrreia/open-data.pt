# The Card4B MYINFO operators

Four publishers — Barraqueiro Oeste, Boa Viagem, Ribatejana and MARE — whose timetables and stop
networks all live on one platform. Card4B's MYINFO is a multi-tenant deployment: each operator is a
folder under `https://myinfo.4cloud.pt`, with the same pages and the same shapes.

One page covers them because there is one integration. Each of them is still their own publisher key
in `publishers.ts`: they made the data, Card4B only hosts it.

## Source

The `myinfo` library (`apps/gatekeeper/src/formats/myinfo/`), eight feeds of two kinds: one
`network` feed per operator — every stop with its position and the lines that call there — and a
`timetable` feed per origin-and-destination pair worth publishing. An operator's public portal is
`https://myinfo.4cloud.pt/IP/MotorBusca/<Operator>/`.

## Access

Public, no credentials, but the allowlist is unusual: because every operator shares one origin,
`deployment.ts` allowlists **folders** rather than hosts, in `MYINFO_OPERATORS`
(`BarraqueiroOeste,BoaViagem,Ribatejana,mare`). Adding an operator is one name there, one publisher
key, and its example feeds.

**Refused since 17 December 2026.** All sixteen feeds last read on the night of 13 to 14 December. The
portal timed out on 12 and 13 December and again from the 15th; from the evening of the 17th every
collection fails in about a second instead: the Gatekeeper's log has Cloudflare's `522` until then and
`403` with `cf-mitigated: challenge` since. Checked on 21 December from a data centre in the United
States: `myinfo.4cloud.pt` now answers through Cloudflare, and its firewall returns `403` ("Sorry, you
have been blocked") for the site's root and every operator's folder, under our User-Agent and under a
browser's alike. Only a cached static file got through. It is their rule, not a change of page, so
nothing in a request changes it, and it has not been checked from a Portuguese connection.

The likely reason is an incident at Card4B. On 18 December Barraqueiro Oeste
[announced](https://barraqueiro-oeste.pt/wp-content/uploads/2026/12/info52_18_12_2026.pdf) that its app
was unavailable because of an IT incident at its technology provider, with service to be restored in
phases once security allows and no date given; Boa Viagem and Ribatejana posted notices about their apps
the same day. The feeds stay on and retry a few times a day, so they recover by themselves if the portal
opens again. If it comes back and still challenges us, ask Card4B to let our requests through: they name
themselves `open-data.pt/1.0 (+https://open-data.pt)` and leave from Cloudflare Workers.

The three operators' sites also say a new timetable search is being prepared, so MYINFO may be replaced.

## Quirks

The landing page carries the whole stop network inline — Barraqueiro Oeste's is 2.3 MB — so the
library reads pages under a 12 MB cap and search answers under 4 MB, and one collection assembles at
most 8 MB before the policy's own source cap applies.

More operators run on MYINFO than we read: about a dozen Portuguese bus operators use it. Each new one
is only worth adding if the data is really theirs to publish and the operator is a publisher we can
name.
