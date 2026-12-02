import { defineFeed } from "#/catalog/define";
import { ARCGIS_DEPLOYMENT, ARCGIS_NORMALIZER, ARCGIS_TRANSFORMER, collectArcgisFeed } from "#/formats/arcgis/index";
import { TOURISM_REFERENCE_POLICY, TOURISM_TERMS } from "#/publishers/turismo-de-portugal/arcgis";

export const FEED = defineFeed(ARCGIS_DEPLOYMENT, {
  slug: "turismo-portugal-surf-spots-feed",
  title: "Principal surf spots in mainland Portugal",
  description: "Principal surf spots, with the competitions they host, website, municipality, tourism region and mapped location.",
  licence: TOURISM_TERMS.licence,
  attribution: TOURISM_TERMS.attribution,
  topics: ["mobility", "environment"],
  config: {
    host: "geo.turismodeportugal.pt",
    service: "server/rest/services/TDP/OpenData_SpotsSurf/MapServer",
    layer: "3",
    fields: "Denominacao,Campeonatos,Website,Localidade,LatLong,FiabilidadeGeo,Freguesia,Concelho,Distrito,NUTSIII,NUTSII,ERT",
  },
  policy: TOURISM_REFERENCE_POLICY,
  staleAfterSeconds: 172_800,
  /** Once a day: Turismo de Portugal's Principais Spots de Surf ArcGIS layer, read whole with only the selected public fields. */
  fetch: ({ config, validator, library, fetch }) => collectArcgisFeed(config, validator, library.hosts, fetch),
  /** The ArcGIS layer into one record per published feature. */
  transform: { normalizer: ARCGIS_NORMALIZER, streaming: (body, context) => ARCGIS_TRANSFORMER.transform(body, context) },
});
