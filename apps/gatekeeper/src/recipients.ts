/**
 * Which receivers of public money are served, whether a body gave it to them or paid them under a contract.
 * The official lists name people too: small farmers, students, families given social support, whoever is hired
 * for a service. The publishers have to name them; nothing here needs them, so a person's row never leaves the
 * Gatekeeper.
 *
 * The first digits of a Portuguese tax number say what its holder is:
 * 5 companies, associations and foundations; 6 public bodies; 71, 72, 77, 78 and 79 funds, entities with
 * no tax residence and others registered by the tax authority itself; 98 and 99 foreign companies and civil
 * partnerships. 1, 2, 3 and 45 are people, 70, 74 and 75 are estates named for who died, and 8 was given
 * to sole traders.
 */
const ENTITY_TAX_ID = /^(?:5\d{8,9}|6\d{8}|7[12789]\d{7}|9[89]\d{7})$/;

/**
 * 90 and 91 go to whatever has no legal personality: clubs and embassies, but also condominiums, named for
 * their address, and undivided estates, named for the family. Only names that say they are a collective pass.
 */
const IRREGULAR_TAX_ID = /^9[01]\d{7}$/;
const COLLECTIVE_NAME =
  /\b(?:ASSOC\w*|CLUBE?|CENTRO|COMISSAO|COMISSOES|CONSELHO|CONSULADO\w*|EMBAIXADA|GRUPO|NUCLEO|BALDIOS|FUNDO|FEDERACAO|FABRICA|PAROQUIA|IGREJA|SOCIEDADE|UNIAO|MOVIMENTO|INSTITUTO|ESCOLA|AGRUPAMENTO|RANCHO|BANDA|CORO|ORQUESTRA|TUNA|LIGA|CASA D[AEO]S?|COOPERATIVA|CONFRARIA|IRMANDADE|MISSAO)\b/;
const PRIVATE_NAME = /\b(?:COND|CONDOMINIO|CONDOMINIOS|ADMINISTRACAO|HERD\w*|HERANCA|CABECA|HS)\b/;

const NAME = "\\p{Lu}\\p{Ll}+";
const PERSON = new RegExp(
  `(?<!\\p{L})(?:[Uu]tente|[Dd]oente|[Aa]lun[oa]|[Bb]olseir[oa]|[Ee]stagiári[oa]|[Ff]ormand[oa]|[Cc]riança|[Mm]enor|[Jj]ovem|[Aa]tleta|[Ii]nvestigadora?) ${NAME}(?: d[aeo]s?)? ${NAME}`,
  "u",
);

/** Whether what a subsidy or a contract is for names the person concerned by their role, as "utente Ana Lopes". A name with no such word before it is not seen. */
export function namesPerson(text: string): boolean {
  return PERSON.test(text);
}

/** Whether the holder of this tax number is an organisation. A foreign one (`E-…`) may be a person, and nothing in the list says which. */
export function isOrganisation(taxId: string, name: string): boolean {
  if (ENTITY_TAX_ID.test(taxId)) return true;
  if (!IRREGULAR_TAX_ID.test(taxId)) return false;
  const plain = name.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase();
  return COLLECTIVE_NAME.test(plain) && !PRIVATE_NAME.test(plain);
}
