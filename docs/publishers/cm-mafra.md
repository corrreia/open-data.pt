# Município de Mafra

The municipality of Mafra. We read the layers of its open-data folder through the shared `arcgis`
library.

## Source

Every feed reads one layer of `https://geomafra.cm-mafra.pt/arcgisext/rest/services/Dados_Abertos`, the
municipality's own ArcGIS server.

## Access

No credentials.

**Only Lisbon gets an answer, since 24 December 2026.** Until then the server answered Cloudflare from
any location. In sampled requests from 24 and 25 December, all 6 that left from Lisbon were answered, in under a
tenth of a second, and all 18 that left from Madrid, Paris or Milan ended in a 522: the server never
accepted the connection. SNIRH does the same ([APA](apa.md)), and what was tried there to choose the
location did not work. A feed's collections mostly leave from the same location, so some Mafra feeds
collect and others fail for days.

A 522 takes about nineteen seconds and the client makes three attempts, so a refused collection ends
near the 60-second deadline, as either `upstream-error` or "Collection deadline exceeded". Both are the
same refusal, and a longer deadline would not help. Mafra would have to accept Cloudflare's addresses
again.
