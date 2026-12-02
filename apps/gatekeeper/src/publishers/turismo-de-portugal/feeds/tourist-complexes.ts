import { defineFeed } from "#/catalog/define";
import { ARCGIS_DEPLOYMENT, ARCGIS_NORMALIZER, ARCGIS_TRANSFORMER, collectArcgisFeed } from "#/formats/arcgis/index";
import { TOURISM_REFERENCE_POLICY, TOURISM_TERMS } from "#/publishers/turismo-de-portugal/arcgis";

export const FEED = defineFeed(ARCGIS_DEPLOYMENT, {
  slug: "turismo-portugal-tourist-complexes-feed",
  title: "Existing tourist complexes in mainland Portugal",
  description:
    "Operating tourist complexes, with their accommodation capacity, facilities, classification, website, address and mapped grounds. Direct contacts and proprietor or operator names are left at the source.",
  licence: TOURISM_TERMS.licence,
  attribution: TOURISM_TERMS.attribution,
  topics: ["economy"],
  config: {
    host: "geo.turismodeportugal.pt",
    service: "server/rest/services/TDP/OpenData_CTExistentes/MapServer",
    layer: "3",
    fields:
      "NrRNET,Denominacao,ETIntegradosCT,PPFIntCT,PIPIntCT,CampoGolfe,CentroConvCong,SPA,HipodromosCentroEq,Casinos,MarinasPortosDocas,AutodromosKarto,CentrosEscolasMerg,ParquesTematicos,OutrosEquip,ClassificacaoTdP,Website,Endereco,CodigoPostal,LocalidadeCP,LatLong,FiabilidadeGeo,Freguesia,Concelho,Distrito,NUTSIII,NUTSII,ERT,CuboETExistentes,CuboEtExistenteCamas,CuboEtExistenteAloj,CuboPPFET,CuboPPFCamas,CuboPPFAloj",
  },
  policy: TOURISM_REFERENCE_POLICY,
  staleAfterSeconds: 172_800,
  /** Once a day: Turismo de Portugal's CT Existentes ArcGIS layer, read whole with only the selected public fields. */
  fetch: ({ config, validator, library, fetch }) => collectArcgisFeed(config, validator, library.hosts, fetch),
  /** The ArcGIS layer into one record per published feature. */
  transform: { normalizer: ARCGIS_NORMALIZER, streaming: (body, context) => ARCGIS_TRANSFORMER.transform(body, context) },
});
