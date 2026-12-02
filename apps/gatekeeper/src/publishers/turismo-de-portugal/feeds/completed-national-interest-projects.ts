import { defineFeed } from "#/catalog/define";
import { ARCGIS_DEPLOYMENT, ARCGIS_NORMALIZER, ARCGIS_TRANSFORMER, collectArcgisFeed } from "#/formats/arcgis/index";
import { TOURISM_REFERENCE_POLICY, TOURISM_TERMS } from "#/publishers/turismo-de-portugal/arcgis";

export const FEED = defineFeed(ARCGIS_DEPLOYMENT, {
  slug: "turismo-portugal-completed-national-interest-projects-feed",
  title: "Completed tourism Projects of National Interest",
  description: "Tourism Projects of National Interest whose official monitoring has concluded, with their accommodation capacity, components, location and recognition dates.",
  licence: TOURISM_TERMS.licence,
  attribution: TOURISM_TERMS.attribution,
  topics: ["economy", "government"],
  config: {
    host: "geo.turismodeportugal.pt",
    service: "server/rest/services/TDP/OpenData_PIN/MapServer",
    layer: "1",
    fields:
      "Denominacao,NrPIN,AreaIntervencao,ET,NrTotalUnidAloj,NrTotalCamasTuristicas,EquipamentosRLAT,OutrasComponentes,DataReconhecimentoPIN,Localidade,FiabilidadeGeo,Freguesia,Concelho,Distrito,NUTSIII,NUTSII,ERT,CuboETExistentes,CuboPPFCamas,CuboPPFAloj,CuboPPFET,CuboPIPCamas,CuboPIPAloj",
  },
  policy: TOURISM_REFERENCE_POLICY,
  staleAfterSeconds: 172_800,
  /** Once a day: Turismo de Portugal's PIN com Acompanhamento Concluído ArcGIS layer, read whole with only the selected public fields. */
  fetch: ({ config, validator, library, fetch }) => collectArcgisFeed(config, validator, library.hosts, fetch),
  /** The ArcGIS layer into one record per published feature. */
  transform: { normalizer: ARCGIS_NORMALIZER, streaming: (body, context) => ARCGIS_TRANSFORMER.transform(body, context) },
});
