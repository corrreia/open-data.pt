# Câmara Municipal de Oeiras

Oeiras publishes municipal reference layers through Oeiras Interativa. We read thirteen of its
GeoServer feature types through the shared `wfs` library.

## Source

The feeds use `https://oeirasinterativa.oeiras.pt/gis/services/dados_abertos/wfs`, asking for each
`dados_abertos:*` feature type in EPSG:4326. Most features have no identifier attribute, so the feeds
keep the identity GeoServer gives each feature (`@id`).

The portal also links static GeoJSON downloads for some layers. Those files are not equivalent
fallbacks: several feeds have no download, the downloads can be years older than the WFS, their
column names differ, and their coordinates are in PT-TM06 rather than the WGS 84 coordinates the WFS
feeds publish.

## Access

No credentials. Since 27 November 2026, the `gis/services` paths have sat behind DiamWall. A request
without its cookie receives a 307 redirect to the same URL and a `__diamwall` cookie; repeating the
request with that cookie receives `503 Service Unavailable — No server is available to handle this
request`. The portal's static download paths still answer, so this is specific to the WFS backend,
not a general outage of Oeiras Interativa.

From Cloudflare the refusal depends on the location a request leaves from. In sampled requests from 20
to 25 December 2026, Lisbon got the 307 redirect above and every other location (Madrid, Paris, Milan,
Marseille) got status 517 with an HTML page. The CKAN catalogue under `/dadosabertos`, which the hourly
environment feed reads, is refused the same way, so all fourteen feeds are down.

The Gatekeeper cannot safely work around a source firewall or replace current WFS layers with older,
schema-incompatible downloads. Restoring these feeds needs Oeiras to make the WFS backend available
again or to exempt the public `gis/services/dados_abertos` and `/dadosabertos` paths from the DiamWall challenge. The
client identifies itself as `open-data.pt/1.0 (+https://open-data.pt)`.

## Quirks

The workspace is stored in PT-TM06. Every feed explicitly asks for EPSG:4326; reading an unqualified
GeoJSON download would otherwise publish metre coordinates as longitude and latitude. The feature
identities are database keys, not row numbers, and are kept because most layers carry no stable ID
column of their own.
