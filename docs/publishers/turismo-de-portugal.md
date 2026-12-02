# Turismo de Portugal

Portugal's national tourism authority. We read its SIGTUR Open Data catalogue: the official mainland
registers of accommodation and tourism businesses, tourism routes and networks, nautical and sports
facilities, heritage places, and tourism planning projects.

## Source

The public portal at `dadosabertos.turismodeportugal.pt` is an ArcGIS Hub catalogue. Its 45 open-data
items point at single layers on `geo.turismodeportugal.pt`, all marked CC BY 4.0. The feeds read 44 of
those layers directly through the shared `arcgis` library. “Praias com Bandeira Azul” is left out
because APA already publishes the national Blue Flag beach list and open-data.pt reads it there.

The data covers mainland Portugal; the portal explicitly excludes Madeira and the Azores. Together
the feeds currently contain about 138,000 features, of which the local-accommodation register holds
about 112,000.

## Access

No credentials. Every layer is public ArcGIS REST. Requests to the host are spaced by 200 ms in the
publisher definition, because the large registers take many pages and all layers can become due on
the same day.

SIGTUR exposes direct email addresses and, in some registers, proprietor, operator, administrator or
manager names. Those columns are deliberately not requested. Establishment names, registry numbers,
public websites, venue addresses, administrative geography and mapped positions remain. The selected
fields are explicit in every feed, so a new source column is not published by accident.

## Quirks

Most layers are rebuilt or marked edited every day. The ArcGIS edit timestamp therefore makes the
Gatekeeper read them again even when no fact changed; the kernel's semantic comparison suppresses an
unchanged collection. ArcGIS object IDs identify records internally, while official register numbers
such as RNAL, RNAAT, RNAVT and RNET remain in the public rows.

Route layers are separate for walking and cycling where Turismo de Portugal publishes them that way.
Their source lines, and the nautical-station boundaries, can exceed the one-mebibyte record limit;
the feeds ask ArcGIS for a two-metre maximum offset, preserving their course while removing vertices
that cannot be distinguished at the scales these national routes are used at.

Nautical-station areas and their welcome-centre points are also separate products: one says the area
a certified network covers, the other where a visitor is received.
