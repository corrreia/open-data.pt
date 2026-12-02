import { defineFeed } from "#/catalog/define";
import { ARCGIS_DEPLOYMENT, ARCGIS_NORMALIZER, ARCGIS_TRANSFORMER, collectArcgisFeed } from "#/formats/arcgis/index";
import { TOURISM_REFERENCE_POLICY, TOURISM_TERMS } from "#/publishers/turismo-de-portugal/arcgis";

export const FEED = defineFeed(ARCGIS_DEPLOYMENT, {
  slug: "turismo-portugal-long-distance-cycling-routes-feed",
  title: "Long-distance cycling routes",
  description: "Official Grandes Rotas promoted for cycling, with their length, website and complete mapped line.",
  licence: TOURISM_TERMS.licence,
  attribution: TOURISM_TERMS.attribution,
  topics: ["mobility", "environment"],
  config: {
    host: "geo.turismodeportugal.pt",
    service: "server/rest/services/TDP/OpenData_GrandesRotasCycling/MapServer",
    layer: "5",
    maxAllowableOffset: "0.00002",
    fields: "Denominaca,ExtTotalRo,Walking,Cycling,Website,Tipo",
  },
  policy: TOURISM_REFERENCE_POLICY,
  staleAfterSeconds: 172_800,
  /** Once a day: Turismo de Portugal's Grandes Rotas Cycling ArcGIS layer, read whole with only the selected public fields. */
  fetch: ({ config, validator, library, fetch }) => collectArcgisFeed(config, validator, library.hosts, fetch),
  /** The ArcGIS layer into one record per published feature. */
  transform: { normalizer: ARCGIS_NORMALIZER, streaming: (body, context) => ARCGIS_TRANSFORMER.transform(body, context) },
});
