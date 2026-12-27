import { plain } from "./format.ts";

/**
 * What a council's money was for, as it is written in the page's address. Nobody publishes it: it is worked out from the
 * purpose of each subsidy and, when that says nothing, from the name of who received it.
 */
export const THEMES = ["festas", "desporto", "escolas", "cultura", "bombeiros", "social", "servicos", "economia", "taxas", "outros"] as const;
export type Theme = (typeof THEMES)[number];

/** The first that matches stands. Both the text and the patterns are without accents. */
const PURPOSE: [Theme, RegExp][] = [
  // A fee nobody had to pay is not money handed over, whatever it was for.
  ["taxas", /\bisenc\w*|\bisent[ao]s?\b|reducao d[ae]s? taxas?|dispensa d[eo] pagamento/],
  ["bombeiros", /bombeir|desencarceramento|intervencao permanente|\beips?\b|protecao civil|incendio/],
  ["festas", /\beventos?\b|carnaval|mercado municipal|\bfeiras?\b|\bfestas?\b|festej|festividades|passagem de ano|marchas populares|santos populares|romaria/],
  [
    "escolas",
    /enriquecimento curricular|\baecs?\b|aec.s|refeic|apoio a familia|jardi(m|ns) de infancia|pre.escolar|\bceb\b|escolar|\bescolas?\b|\balunos?\b|extracurricular|creche|bercario|\bcaf\b|\baaaf\b|educativ|educacao|visitas? de estudo|estudantes?|bolsas? de estudo|universi|ensino/,
  ],
  [
    "desporto",
    /desportiv|desporto|relvado|atletismo|atividade fisica|futebol|futsal|ciclismo|\btrofeu|epoca|pavilhao|torneio|campeonato|federad|\batletas?\b|piscina|ginasio|\bprovas?\b/,
  ],
  [
    "social",
    /\bsocial|\bsociais|\brsi\b|\bidos|\bsaas\b|\blar\b|\blares\b|reformad|cuidador|deficien|\bsaude|inclusao|alimentar|habitac|arrendamento|solidari|centros? de dia|domiciliar|vulnerave|carenciad|covid/,
  ],
  [
    "servicos",
    /residuos|limpeza|\blixo|saneamento|aguas (pluviais|residuais)|abastecimento de agua|transportes? (publico|coletivo|rodoviario|urbano)s?|servico publico operado|mobilidade|tarifari|estacionamento|espacos? (publico|verde)s?|jardins\b|ambient|florest|energetic|canil|animais|animal|reciclagem|carbonic/,
  ],
  [
    "cultura",
    /cultur|music|\bbandas?\b|teatr|museu|patrimonio|exposic|\blivros?\b|festival|\bartes?\b|artistic|igreja|\bdancas?\b|rancho|filarmon|folclor|cinema|etnograf|recreativ/,
  ],
  ["economia", /comercio|comercia|empreg|empresa|turis|agric|agropecuari|pecuari|economic|empreendedor|investimento|inovacao|incubador|mercados?\b/],
];
const NAME: [Theme, RegExp][] = [
  ["bombeiros", /bombeir/],
  [
    "escolas",
    /agrupamento de escolas|\bescolas?\b|encarregados de educacao|associacao de pais|associacao de estudantes|universidade|\binstituto politecnico|\bjardi(m|ns) de infancia|\bcreche/,
  ],
  [
    "desporto",
    /desport|futebol|futsal|\bsport|atletic|\bginas|academico|\bcicl|\bsurf|\btenis|hoquei|basquet|andebol|voleibol|judo|karate|patin|natacao|nautic|\bvela\b|\bremo\b|\bcanoagem|automovel|motard|motoclube|\bfc\b|\bsc\b/,
  ],
  [
    "social",
    /\bsocial|solidari|misericordia|reformad|\bidos|socorros|centro de dia|deficien|cruz vermelha|dadores|paroquial|\bcercis?|caritas|bem.estar|\blar\b|apoio a|infancia|mutualista|alcoolic|cancro/,
  ],
  [
    "cultura",
    /cultur|recreativ|recreio|music|teatr|dramatic|filarmon|casa do povo|histori|rancho|folclor|patrimonio|melhoramentos|\bbanda\b|fabrica d[ae] igreja|\bcoro\b|coral|orfeao|\bartes?\b|\bdanca|etnograf|orquestra|museu|\btuna\b|escut/,
  ],
  ["festas", /comissao de festas|\bfestas\b|\beventos\b/],
  ["servicos", /ambiente|residuos|\baguas?\b|transport|camionagem|rodoviari|carris|\bmetro\b|saneamento|energia|animais|estacionamento|parqueamento|florest|cacador|\bcaca\b/],
  ["economia", /comerci|empresari|industria|agricol|agricultor|turismo|produtores|criadores|desenvolvimento|empreend|cooperativa/],
];

export function themeOf(purpose: string | null, recipient: string): Theme {
  const [said, name] = [plain(purpose ?? ""), plain(recipient)];
  return (PURPOSE.find(([, pattern]) => pattern.test(said)) ?? NAME.find(([, pattern]) => pattern.test(name)))?.[0] ?? "outros";
}

export const isTheme = (text: string | undefined): text is Theme => THEMES.some((theme) => theme === text);
