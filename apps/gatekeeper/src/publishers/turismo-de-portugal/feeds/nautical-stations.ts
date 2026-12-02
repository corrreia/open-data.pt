import { defineFeed } from "#/catalog/define";
import { ARCGIS_DEPLOYMENT, ARCGIS_NORMALIZER, ARCGIS_TRANSFORMER, collectArcgisFeed } from "#/formats/arcgis/index";
import { TOURISM_REFERENCE_POLICY, TOURISM_TERMS } from "#/publishers/turismo-de-portugal/arcgis";

export const FEED = defineFeed(ARCGIS_DEPLOYMENT, {
  slug: "turismo-portugal-nautical-stations-feed",
  title: "Certified nautical stations",
  description: "The areas covered by Portugal’s certified nautical stations, with their designation and mapped boundary.",
  licence: TOURISM_TERMS.licence,
  attribution: TOURISM_TERMS.attribution,
  topics: ["mobility", "economy"],
  config: {
    host: "geo.turismodeportugal.pt",
    service: "server/rest/services/TDP/OpenData_EstacoesNauticas_POL/MapServer",
    layer: "27",
    maxAllowableOffset: "0.00002",
    fields: "Denominacao,EntidadeCoordenadora,ConcelhosAbrangidos,Distrito,NUTSIII,NUTSII,ERT",
  },
  policy: TOURISM_REFERENCE_POLICY,
  staleAfterSeconds: 172_800,
  /** Once a day: Turismo de Portugal's Estações Náuticas ArcGIS layer, read whole with only the selected public fields. */
  fetch: ({ config, validator, library, fetch }) => collectArcgisFeed(config, validator, library.hosts, fetch),
  /** The ArcGIS layer into one record per published feature. */
  transform: { normalizer: ARCGIS_NORMALIZER, streaming: (body, context) => ARCGIS_TRANSFORMER.transform(body, context) },
});
