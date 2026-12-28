import type { Words } from "./language.ts";

/**
 * What you are asked: one proposal from each of the ten groups and one from the Government, as each stood in its first
 * plenary vote. The question says what the official title says, in everyday words.
 */
export const QUESTIONS: readonly { vote: string; ask: Words }[] = [
  {
    vote: "171873",
    ask: { pt: "Dar dias extra de férias a quem doa sangue regularmente?", en: "Give regular blood donors extra days of holiday?" },
  },
  {
    vote: "182886",
    ask: {
      pt: "Acabar com as portagens e com a parceria público-privada nas pontes 25 de Abril e Vasco da Gama?",
      en: "Scrap the tolls and the public-private partnership on Lisbon’s two Tagus bridges?",
    },
  },
  {
    vote: "139930",
    ask: {
      pt: "Proibir tapar o rosto em espaços públicos, com algumas exceções?",
      en: "Ban covering your face in public places, with some exceptions?",
    },
  },
  {
    vote: "139604",
    ask: { pt: "Baixar o IRC, o imposto sobre os lucros das empresas?", en: "Cut IRC, the tax on company profits?" },
  },
  {
    vote: "139639",
    ask: {
      pt: "Criar um programa nacional para reduzir os eucaliptos?",
      en: "Set up a national programme to cut back eucalyptus trees?",
    },
  },
  {
    vote: "171060",
    ask: { pt: "Limitar as rendas nos novos contratos de casas?", en: "Limit the rent in new housing contracts?" },
  },
  {
    vote: "139147",
    ask: {
      pt: "Reforçar a lei penal contra a ocupação ilegal de imóveis?",
      en: "Toughen criminal law against squatting?",
    },
  },
  {
    vote: "171711",
    ask: {
      pt: "Passe de transportes gratuito para jovens até aos 25 anos?",
      en: "Free public transport passes for young people up to 25?",
    },
  },
  {
    vote: "172400",
    ask: {
      pt: "Criar um prémio salarial que valorize as qualificações de quem trabalha?",
      en: "Create a salary bonus that rewards workers’ qualifications?",
    },
  },
  {
    vote: "172307",
    ask: {
      pt: "Aumentar o que se desconta no IRS por cada filho, com um acréscimo a dobrar a partir do terceiro?",
      en: "Raise the income tax deduction per child, doubling the extra from the third child on?",
    },
  },
  {
    vote: "172210",
    ask: {
      pt: "Alargar a licença parental inicial e os períodos só da mãe e só do pai?",
      en: "Extend initial parental leave, and the parts reserved for each parent?",
    },
  },
];
