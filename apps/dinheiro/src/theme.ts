import { plain } from "./format.ts";

/**
 * What a council's money was for, as it is written in the page's address. Nobody publishes it: it is worked out from the
 * purpose of each subsidy and from the name of who received it. `docs/dinheiro.md` says how often that is wrong.
 */
export const THEMES = ["festas", "desporto", "escolas", "cultura", "bombeiros", "social", "servicos", "economia", "taxas", "outros"] as const;
export type Theme = (typeof THEMES)[number];

type Words = Partial<Record<Theme, RegExp>>;

/** A fee nobody had to pay is not money handed over, whatever it was for. */
const WAIVED = /\bisenc\w*|\bisent[ao]s?\b|\breducao (em \d+ )?(d[aeo]s? )?(pagamento )?(d[aeo]s? )?(valor )?(d[aeo]s? )?taxas?\b/;

/** Words that say what the money was for by themselves. The patterns, like the text, have no accents. */
const PURPOSE = {
  bombeiros: /bombeir|desencarceramento|intervencao permanente|primeira intervencao|\beips?\b|protecao civil|incendio|pre hospitalar|ambulancia|naufrag/,
  festas: /carnaval|\bfeiras?\b|\bfestas?\b|festej|festividades|passagem de ano|marchas populares|santos populares|romaria|animacao (de )?(verao|natal)|magusto/,
  escolas:
    /enriquecimento (curricular|escolar)|\baecs?\b|\baec s\b|refeicoes escolares|refeicoes aos alunos|(servico|componente) de apoio a familia|pre escolar|\balunos?\b|extracurricular|\bcafs?\b|\baaafs?\b|ano letivo|ano lectivo|visitas? de estudo|bolsas? de estudo|ensino (profissional|superior|basico|secundario)|educacao pre/,
  desporto:
    /desportiv|\bdesporto|relvado|relva sintetica|relva natural|atletismo|atividade fisica|futebol|futsal|futevolei|andebol|basquete|voleibol|hoquei|patinagem|natacao|ginastica|\btenis\b|\bpadel\b|\bjudo\b|karate|\bkempo\b|triatlo|ciclismo|\brally?e?\b|\benduro\b|\btrail\b|maratona|\btrofeu|torneio|campeonato|\batletas?\b|polidesportivo|circuito internacional|\bbaja\b/,
  servicos:
    /residuos|limpeza (urbana|publica|do espaco|e desobstrucao)|\blixos?\b|saneamento|aguas (pluviais|residuais)|abastecimento de agua|tarif\w* (social|da agua|para a coesao)|transportes? (publicos?|coletivos?|colectivos?|rodoviarios?|urbanos?|de passageiros)|servico publico (operado|de passageiros|de transporte)|obrigac(ao|oes) de servico publico|mobilidade urbana|\bcosp\b|florestal|florestais|\bcanil\b|animais (de rua|errantes)|causa animal|neutralidade carbonica|espacos verdes urbanos|paisagem protegida/,
  social:
    /\brsi\b|insercao social|rendimento social|\bsaasi?\b|ac?cao social|apoio social|acompanhamento social|respostas? sociais|resposta social|desenvolvimento social|equipamentos? socia|\bidos[ao]s?\b|terceira idade|envelhecimento|\berpis?\b|\blar\b|centros? de dia|domiciliari|cuidador|deficien|inclusao|refugiad|sem abrigo|resposta alimentar|banco alimentar|carenciad|vulnerab|desfavorecid|cuidados continuados|hospital\b|\bipss\b|saude mental|centro social|fins sociais|medicamentos/,
  cultura:
    /cultura(l|is)\b|\ba cultura\b|music|\bbandas?\b|filarmon|teatr|museu|\bigrejas?\b|\bcapelas?\b|folclor|\bdancas?\b|cinema|documentario|\bfilm\b|\bfilmes?\b|\bserie\b|etnograf|orquestra|santuario|literatura|\borgao sinfonico|\blivros?\b|patrimonio (imaterial|cultural|historico)|\bartes\b|artistic/,
  economia:
    /\bcomercio\b|\bempresas?\b|empreend|turismo|turistic|agropecuari|agricultura|pecuari|economia local|actividades economicas|atividades economicas|criacao de emprego|produtos endogenos|web summ?i?t/,
} satisfies Words;

/** A fire brigade is paid to be one, even when the text starts with the pool it watches or the race it stands by. */
const BRIGADE = /bombeir|\bb v\b/;

/** What the name of who received it says. */
const NAME = {
  bombeiros: /ass\w* humanitaria (?!de solidariedade)|nadadores salvadores|socorro no mar/,
  festas: /comissao de festas|\bfestas\b|\beventos\b|sebastianas/,
  escolas:
    /agrupamento de escolas|\bescolas?\b|encarregados|enc ?educ|ass\w* (de )?pais (?!e? ?amigos)|associacao de estudantes|universidade|instituto politecnico|conservatorio|ensino|\bcreche|jardi(m|ns) de infancia|\bcoop ens\b/,
  desporto:
    /desport|\bdesp\b|futebol|futsal|\bsport|atletic|\bgina(s|z)|academico d|\bcicl|\bsurf|\btenis|hoquei|basket|basquet|andebol|voleibol|badminton|\bjudo|karate|\bkempo\b|patin|natacao|nautic|\bnaval\b|\bvela\b|\bremo\b|canoagem|equestre|hipic|automovel|motard|moto ?clube?|triatlo|atletismo|\bf c\b|\bfc\b|\bs c\b|\bsc\b|\ba d c?\b|\bg d\b|\bu d\b|circuito/,
  servicos:
    /ambiente|residuos|\blixos\b|\baguas?\b|transport|transdev|camionagem|rodoviari|carris|\bmetro\b|saneamento|servicos municipalizados|animais|parqueamento|florest|\bcaca\b|cacador|paisagem protegida/,
  social:
    /\bsocial|\bsociais|solidari|misericordia|reformad|pensionist|\bidosos|socorros|centro de dia|deficien|diminuid|inadaptad|paralisia|\bcerci|appacdm|cruz vermelha|dadores|centro paroquial|centro comunitario|comunitaria|patronato|caritas|bem estar|\blar\b|apoio a|mutualista|toxicodepend|alcoolic|cancro|beneficen|assistencia|\bipss\b|intervencao comun|centro de saude|farmacias|planeamento da familia/,
  cultura:
    /cultur|recreativ|recreio|music|teatr|dramatic|cenico|filarmon|casa (do )?povo|confraria|escritores|arquite?ct?ura|histori|rancho folc|folclor|patrimonio|melhoramentos|\bbanda\b|\bigreja|diocese|\bcoro\b|coral|orfeao|\bartes?\b|artistic|\bdanca|etnograf|orquestra|museu|\btuna\b|escut|irmandade (?!da santa casa)|imperio|\bfilme?\b|\bcine/,
  economia:
    /comerci|empresari|industri|agricol|agro|pecuari|agricultor|turismo|produtores|criadores|empreend|desenvolvimento (local|regional|rural|economico|turistico|e iniciativas)/,
} satisfies Words;

/** Words that also turn up beside others, so they only count when neither of the above says anything. */
const HINT = {
  festas: /\beventos?\b|mercado municipal|iluminac(ao|oes) de natal/,
  escolas: /escolar|\bescolas?\b|creche|infantil|infancia|educa|estudantes?|formacao profissional|refeic/,
  desporto: /pavilhao|piscina|ginasio|\bprovas?\b|\bepoca\b/,
  social: /\bsocia(l|is)\b|\bsaude\b|habitac|arrendamento|solidari|alimentar/,
  servicos: /limpeza|espacos? verdes?|jardins\b|ambient|energetic|\btransportes?\b/,
  cultura: /recreativ|exposic|festival|associativismo|patrimonio|espetaculo/,
  economia: /investimento|inovacao|incubador|\bcovid\b|estabelecimentos?\b|\brendas?\b/,
} satisfies Words;
const HINT_NAME = {
  desporto: /\bclube?\b/,
  economia: /\blda\b|unipessoal/,
} satisfies Words;

/** The theme whose words come first in the text: what is said first is what it is about. */
function first(words: Words, text: string): Theme | undefined {
  let found: Theme | undefined;
  let earliest = Infinity;
  for (const theme of THEMES) {
    const at = words[theme]?.exec(text)?.index ?? Infinity;
    if (at < earliest) [found, earliest] = [theme, at];
  }
  return found;
}

export function themeOf(purpose: string | null, recipient: string): Theme {
  const [said, name] = [plain(purpose ?? ""), plain(recipient)];
  if (WAIVED.test(said)) return "taxas";
  if (BRIGADE.test(name)) return "bombeiros";
  return first(PURPOSE, said) ?? first(NAME, name) ?? first(HINT, said) ?? first(HINT_NAME, name) ?? "outros";
}

export const isTheme = (text: string | undefined): text is Theme => THEMES.some((theme) => theme === text);
