import { defineFeed } from "#/catalog/define";
import { ARCGIS_DEPLOYMENT, ARCGIS_NORMALIZER, ARCGIS_TRANSFORMER, collectArcgisFeed } from "#/formats/arcgis/index";
import { TOURISM_REGISTRY_POLICY, TOURISM_TERMS } from "#/publishers/turismo-de-portugal/arcgis";

export const FEED = defineFeed(ARCGIS_DEPLOYMENT, {
  slug: "turismo-portugal-tourist-entertainment-agents-feed",
  title: "Tourist entertainment establishments in mainland Portugal",
  description:
    "Every establishment in the national tourist-entertainment register (RNAAT), with the activities it offers, whether they are recognised as nature tourism, its brands and mapped location. Direct email addresses are left at the source.",
  licence: TOURISM_TERMS.licence,
  attribution: TOURISM_TERMS.attribution,
  topics: ["economy", "mobility"],
  config: {
    host: "geo.turismodeportugal.pt",
    service: "server/rest/services/TDP/OpenData_AAT/MapServer",
    layer: "8",
    fields:
      "NrRNAAT,Denominacao,Marcas,Tipologia,ActArLivreNatAvent,IdentActArLivreNaturAv,ActMarTuristicas,IdentActMarTuristicas,ActCulturais,IdentActCulturais,ActTurismoNatureza,IdentActTurNatur,Website,Endereco,CodigoPostal,LocalidadeCP,LatLong,FiabilidadeGeo,Freguesia,Concelho,Distrito,NUTSIII,NUTSII,NUTSI,SeloCleanSafe",
  },
  policy: TOURISM_REGISTRY_POLICY,
  staleAfterSeconds: 172_800,
  /** Once a day: Turismo de Portugal's Agentes de Animação Turística (Estabelecimentos) ArcGIS layer, read whole with only the selected public fields. */
  fetch: ({ config, validator, library, fetch }) => collectArcgisFeed(config, validator, library.hosts, fetch),
  /** The ArcGIS layer into one record per published feature. */
  transform: { normalizer: ARCGIS_NORMALIZER, streaming: (body, context) => ARCGIS_TRANSFORMER.transform(body, context) },
});
