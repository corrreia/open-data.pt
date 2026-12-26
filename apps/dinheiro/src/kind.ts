import { type Kind, plain } from "./format.ts";

const COMPANY =
  /\b(lda|limitada|unipessoal|sgps|s a|sa|e m|em|eim|crl|c r l|sociedade anonima|sucursal|e i r l|s l|sad|sduq|banco)$|\b(lda|unipessoal|sgps|sucursal em portugal)\b|\b(s a|e m|e i m)\b/;
const ASSOCIATION =
  /\b(assoc\w*|ass|fundacao|misericordia|clube|club|centro social|centro comunitario|centro popular|centro de acolhimento|centro acolhimento|centro infantil|aeroclube|grupo de amigos|servico social do pessoal|casa do pessoal|lar de|uniao|centro paroquial|centro cultural|centro recreativo|centro de dia|ipss|bombeiros|filarmonica|banda|rancho|federacao|confederacao|grupo desportivo|grupo recreativo|grupo folclorico|grupo de teatro|agrupamento de escuteiros|corpo nacional de escutas|liga|casa do povo|caritas|cruz vermelha|fabrica da igreja|fabrica igreja|paroquia|irmandade|confraria|obra|sporting|futebol|atletico|academico|cooperativa de solidariedade|cercis?\w*|moto clube|sociedade musical|sociedade recreativa|instrucao e recreio|recreativa|recreativo|desportivo|desportiva|comissao de festas|baldios|compartes|coro|orfeao|tuna|orquestra|ong|ongd|apee|apais|associados)\b/;

/** What an organisation is, going by its name: a legal suffix wins over a word like “clube”. */
export function kindOf(name: string): Kind {
  const text = plain(name);
  if (COMPANY.test(text)) return "company";
  return ASSOCIATION.test(text) ? "association" : "other";
}
