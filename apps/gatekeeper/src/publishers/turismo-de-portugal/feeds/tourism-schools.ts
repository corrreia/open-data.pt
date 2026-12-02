import { defineFeed } from "#/catalog/define";
import { ARCGIS_DEPLOYMENT, ARCGIS_NORMALIZER, ARCGIS_TRANSFORMER, collectArcgisFeed } from "#/formats/arcgis/index";
import { TOURISM_REFERENCE_POLICY, TOURISM_TERMS } from "#/publishers/turismo-de-portugal/arcgis";

export const FEED = defineFeed(ARCGIS_DEPLOYMENT, {
  slug: "turismo-portugal-tourism-schools-feed",
  title: "Turismo de Portugal schools",
  description: "Turismo de Portugal’s hotel and tourism schools, with their courses, training capacity, facilities, website, address and mapped location.",
  licence: TOURISM_TERMS.licence,
  attribution: TOURISM_TERMS.attribution,
  topics: ["economy", "society"],
  config: {
    host: "geo.turismodeportugal.pt",
    service: "server/rest/services/TDP/OpenData_EscolasTdP/MapServer",
    layer: "12",
    fields:
      "Denominacao,CapacidadeEscola,CET,IdentCET,FormacaoDualOTJ,IdentCursosFormDualOTJ,CursosDuplaCertif,IdentCursosDuplaCertif,FormContinuaProfissional,HotelAplicacao,CapacAlojamentoHotel,RestauranteAplicacao,CapacRestauranteEmPe,CapacRestauranteSentado,ServicoCatering,Auditorio,CapacAuditorio,SalaReunioes,CapacSalaReunioes,WorkshopsSeminarios,AluguerOutrosEspacos,IdentOutrosEspacos,ObservacoesTdP,Website,Endereco,CodigoPostal,LocalidadeCP,LatLong,FiabilidadeGeo,Freguesia,Concelho,Distrito,NUTSIII,NUTSII,ERT",
  },
  policy: TOURISM_REFERENCE_POLICY,
  staleAfterSeconds: 172_800,
  /** Once a day: Turismo de Portugal's Escolas do Turismo de Portugal ArcGIS layer, read whole with only the selected public fields. */
  fetch: ({ config, validator, library, fetch }) => collectArcgisFeed(config, validator, library.hosts, fetch),
  /** The ArcGIS layer into one record per published feature. */
  transform: { normalizer: ARCGIS_NORMALIZER, streaming: (body, context) => ARCGIS_TRANSFORMER.transform(body, context) },
});
