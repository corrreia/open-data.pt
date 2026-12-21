import { defineFeed } from "#/catalog/define";
import { ARCGIS_DEPLOYMENT, ARCGIS_NORMALIZER, ARCGIS_TRANSFORMER, collectArcgisFeed } from "#/formats/arcgis/index";
import { TOURISM_REGISTRY_POLICY, TOURISM_TERMS } from "#/publishers/turismo-de-portugal/arcgis";

export const FEED = defineFeed(ARCGIS_DEPLOYMENT, {
  slug: "turismo-portugal-travel-agencies-feed",
  title: "Travel agency branches in mainland Portugal",
  description: "Every branch registered in the national travel-agency register (RNAVT), with its trading name, website, mapped location and administrative geography.",
  licence: TOURISM_TERMS.licence,
  attribution: TOURISM_TERMS.attribution,
  topics: ["economy", "mobility"],
  config: {
    host: "geo.turismodeportugal.pt",
    service: "server/rest/services/TDP/OpenData_AVT/MapServer",
    layer: "9",
    fields: "NrRNAVT,Denominacao,Marca,Website,Endereco,CodigoPostal,LocalidadeCP,LatLong,FiabilidadeGeo,Freguesia,Concelho,Distrito,NUTSIII,NUTSII,ERT,SeloCleanSafe",
  },
  policy: TOURISM_REGISTRY_POLICY,
  staleAfterSeconds: 172_800,
  /** Once a day: Turismo de Portugal's Agências de Viagens e Turismo (Balcões) ArcGIS layer, read whole with only the selected public fields. */
  fetch: ({ config, validator, library, fetch }) => collectArcgisFeed(config, validator, library.hosts, fetch),
  /** The ArcGIS layer into one record per published feature. */
  transform: { normalizer: ARCGIS_NORMALIZER, streaming: (body, context) => ARCGIS_TRANSFORMER.transform(body, context) },
});
