import { defineFeed } from "#/catalog/define";
import { ARCGIS_DEPLOYMENT, ARCGIS_NORMALIZER, ARCGIS_TRANSFORMER, collectArcgisFeed } from "#/formats/arcgis/index";
import { LOCAL_ACCOMMODATION_POLICY, TOURISM_TERMS } from "#/publishers/turismo-de-portugal/arcgis";

export const FEED = defineFeed(ARCGIS_DEPLOYMENT, {
  slug: "turismo-portugal-local-accommodation-feed",
  title: "Registered local accommodation in mainland Portugal",
  description:
    "Every establishment in the national local-accommodation register (RNAL) for mainland Portugal, with its modality, capacity, registration and opening dates, address and mapped location.",
  licence: TOURISM_TERMS.licence,
  attribution: TOURISM_TERMS.attribution,
  topics: ["economy"],
  config: {
    host: "geo.turismodeportugal.pt",
    service: "server/rest/services/TDP/OpenData_AL/MapServer",
    layer: "6",
    fields:
      "NrRNAL,Denominacao,DataRegisto,DataAberturaPublico,Modalidade,NrUtentes,Endereco,CodigoPostal,LOCALIDADE,LatLong,FiabilidadeGeo,DTMNFR,Freguesia,Concelho,Distrito,NUTSIII,NUTSII,ERT,SeloCleanSafe",
  },
  policy: LOCAL_ACCOMMODATION_POLICY,
  staleAfterSeconds: 172_800,
  /** Once a day: Turismo de Portugal's Alojamento Local ArcGIS layer, read whole with only the selected public fields. */
  fetch: ({ config, validator, library, fetch }) => collectArcgisFeed(config, validator, library.hosts, fetch),
  /** The ArcGIS layer into one record per published feature. */
  transform: { normalizer: ARCGIS_NORMALIZER, streaming: (body, context) => ARCGIS_TRANSFORMER.transform(body, context) },
});
