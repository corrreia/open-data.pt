import { defineFeed } from "#/catalog/define";
import { ARCGIS_DEPLOYMENT, ARCGIS_NORMALIZER, ARCGIS_TRANSFORMER, collectArcgisFeed } from "#/formats/arcgis/index";
import { TOURISM_REFERENCE_POLICY, TOURISM_TERMS } from "#/publishers/turismo-de-portugal/arcgis";

export const FEED = defineFeed(ARCGIS_DEPLOYMENT, {
  slug: "turismo-portugal-active-national-interest-projects-feed",
  title: "Tourism Projects of National Interest under monitoring",
  description: "Tourism Projects of National Interest currently under official monitoring, with their investment, capacity, employment, location and recognition dates.",
  licence: TOURISM_TERMS.licence,
  attribution: TOURISM_TERMS.attribution,
  topics: ["economy", "government"],
  config: {
    host: "geo.turismodeportugal.pt",
    service: "server/rest/services/TDP/OpenData_PINAcompanhamento/MapServer",
    layer: "0",
    fields:
      "Denominacao,NrPIN,AreaIntervencao,ET,NrTotalUnidAloj,NrTotalCamasTuristicas,EquipamentosRLAT,OutrasComponentes,Investimento,PostosTrabalhoDiretos,DataReconhecimentoPIN,Localidade,FiabilidadeGeo,Freguesia,Concelho,Distrito,NUTSIII,NUTSII,ERT,CuboETExistentes,CuboEtExistenteCamas,CuboEtExistenteAloj,CuboPPFET,CuboPPFCamas,CuboPPFAloj",
  },
  policy: TOURISM_REFERENCE_POLICY,
  staleAfterSeconds: 172_800,
  /** Once a day: Turismo de Portugal's PIN em Acompanhamento ArcGIS layer, read whole with only the selected public fields. */
  fetch: ({ config, validator, library, fetch }) => collectArcgisFeed(config, validator, library.hosts, fetch),
  /** The ArcGIS layer into one record per published feature. */
  transform: { normalizer: ARCGIS_NORMALIZER, streaming: (body, context) => ARCGIS_TRANSFORMER.transform(body, context) },
});
