import { defineFeed } from "#/catalog/define";
import { ARCGIS_DEPLOYMENT, ARCGIS_NORMALIZER, ARCGIS_TRANSFORMER, collectArcgisFeed } from "#/formats/arcgis/index";
import { TOURISM_REFERENCE_POLICY, TOURISM_TERMS } from "#/publishers/turismo-de-portugal/arcgis";

export const FEED = defineFeed(ARCGIS_DEPLOYMENT, {
  slug: "turismo-portugal-blue-flag-ecotourism-boats-feed",
  title: "Blue Flag ecotourism boats",
  description: "Ecotourism boats awarded the Blue Flag, with their designation, operating area and mapped home location.",
  licence: TOURISM_TERMS.licence,
  attribution: TOURISM_TERMS.attribution,
  topics: ["environment", "mobility"],
  config: {
    host: "geo.turismodeportugal.pt",
    service: "server/rest/services/TDP/OpenData_EmbarcacoesBA/MapServer",
    layer: "0",
    fields: "Denominação,Tipologia,Longitude,Latitude,Região,DICO",
  },
  policy: TOURISM_REFERENCE_POLICY,
  staleAfterSeconds: 172_800,
  /** Once a day: Turismo de Portugal's Embarcações com Bandeira Azul ArcGIS layer, read whole with only the selected public fields. */
  fetch: ({ config, validator, library, fetch }) => collectArcgisFeed(config, validator, library.hosts, fetch),
  /** The ArcGIS layer into one record per published feature. */
  transform: { normalizer: ARCGIS_NORMALIZER, streaming: (body, context) => ARCGIS_TRANSFORMER.transform(body, context) },
});
