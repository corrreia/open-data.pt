import { defineFeed } from "#/catalog/define";
import { ARCGIS_DEPLOYMENT, ARCGIS_NORMALIZER, ARCGIS_TRANSFORMER, collectArcgisFeed } from "#/formats/arcgis/index";
import { TOURISM_REFERENCE_POLICY } from "#/publishers/turismo-de-portugal/arcgis";

export const FEED = defineFeed(ARCGIS_DEPLOYMENT, {
  slug: "turismo-portugal-tourist-complex-preliminary-enquiries-feed",
  title: "Favourable preliminary opinions for tourist complexes",
  description:
    "Tourist-complex preliminary information requests that received a favourable Turismo de Portugal opinion, with planned capacity, facilities, investment, location and decision date.",
  licence: "cc-by-4.0",
  attribution: "Turismo de Portugal, I.P.",
  topics: ["economy", "government"],
  config: {
    host: "geo.turismodeportugal.pt",
    service: "server/rest/services/TDP/OpenData_CT_PIP_PF/MapServer",
    layer: "5",
    fields:
      "NrRNET,Denominacao,PPFIntCT,PIPIntCT,AlteracoesCTClassif,CampoGolfe,CentroConvCong,SPA,HipodromosCentroEq,Casinos,MarinasPortosDocas,AutodromosKarto,CentrosEscolasMerg,ParquesTematicos,OutrosEquip,Endereco,Localidade,FiabilidadeGeo,Freguesia,Concelho,Distrito,NUTSIII,NUTSII,ERT,CuboETExistentes,CuboEtExistenteCamas,CuboEtExistenteAloj,CuboPPFET,CuboPPFCamas,CuboPPFAloj",
  },
  policy: TOURISM_REFERENCE_POLICY,
  staleAfterSeconds: 172_800,
  /** Once a day: Turismo de Portugal's PIP de CT com Parecer Favorável do TdP ArcGIS layer, read whole with only the selected public fields. */
  fetch: ({ config, validator, library, fetch }) => collectArcgisFeed(config, validator, library.hosts, fetch),
  /** The ArcGIS layer into one record per published feature. */
  transform: { normalizer: ARCGIS_NORMALIZER, streaming: (body, context) => ARCGIS_TRANSFORMER.transform(body, context) },
});
