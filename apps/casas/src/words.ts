/** Every sentence on the screen, in both languages. `en` has the type of `pt`, so a text missing in English does not compile. */
import type { Language } from "./language.ts";

const pt = {
  rateFrom: (month: string) => `O juro de partida é o dos créditos novos para comprar casa em ${month} (INE).`,
  rateGuess: "O juro de partida, 3%, é uma suposição.",
  locale: "pt-PT",
  other: "EN",
  otherName: "English",
  where: "Onde?",
  income: "Quanto ganhas por mês?",
  none: "Nenhum concelho com esse nome",
  buys: "Compras uma casa de",
  small: "Não chega para um T0 novo.",
  home: (kind: string) => `É um ${kind}.`,
  big: "É um T5 ou maior.",
  near: (name: string, km: string) => `T2 mais perto: ${name}, a ${km} km`,
  toMap: "Voltar ao mapa",
  tap: "Toca no mapa ou escreve",
  sums: "Ver as contas",
  mapTitle: "Onde chega para um T2?",
  lead: (n: number, all: number) => (n === 0 ? `Em nenhum dos ${all} concelhos.` : n === all ? `Em todos os ${all} concelhos.` : `Em ${n} dos ${all} concelhos.`),
  legend: ["Nem um T1", "Só um T1", "T2 ou maior"],
  kinds: ["", "T0", "T1", "T2", "T3", "T4", "T5"],
  sumsTitle: "As contas",
  bill: ["Preço da casa", "Entrada", "Prestação por mês", "Preço por m²"],
  share: "Parte do rendimento para a casa",
  shares: ["Um quarto", "Um terço", "Dois quintos"],
  years: "Prazo do empréstimo",
  yearsOf: (n: number) => `${n} anos`,
  deposit: "Entrada",
  rate: (r: string) => `Taxa de juro: ${r}%`,
  close: "Fechar",
  notes: (
    year: number,
    rate: string,
  ) => `O preço é a mediana por m² das casas vendidas em ${year}, novas e usadas (INE). Metade foi mais barata, metade mais cara. A área conta com as paredes.<br><br>
      O ganho é o que recebes já com os descontos feitos; se forem dois, soma os dois. Não entram impostos, escritura nem seguros. ${rate}<br><br>
      Os tamanhos de T0 a T5 são os mínimos da lei (RGEU, artigo 67.º). As distâncias são em linha reta.<br><br>
      Dados do INE, da DGT, do IPMA e do OpenStreetMap, por <a href="https://open-data.pt">open-data.pt</a>.`,
};

export type Words = typeof pt;

const en: Words = {
  rateFrom: (month) => `The starting rate is that of new loans to buy a home in ${month} (INE).`,
  rateGuess: "The starting rate, 3%, is an assumption.",
  locale: "en-GB",
  other: "PT",
  otherName: "Português",
  where: "Where?",
  income: "Take-home pay per month?",
  none: "No municipality by that name",
  buys: "You can buy a home of",
  small: "Not enough for a new studio.",
  home: (kind) => `That's a ${kind}.`,
  big: "That's a 5-bed or larger.",
  near: (name, km) => `Nearest 2-bed: ${name}, ${km} km`,
  toMap: "Back to the map",
  tap: "Tap the map or type",
  sums: "See the sums",
  mapTitle: "Where can you afford a 2-bed?",
  lead: (n, all) => (n === 0 ? `In none of the ${all} municipalities.` : n === all ? `In all ${all} municipalities.` : `In ${n} of ${all} municipalities.`),
  legend: ["Not even a 1-bed", "Only a 1-bed", "2-bed or larger"],
  kinds: ["", "studio", "1-bed", "2-bed", "3-bed", "4-bed", "5-bed"],
  sumsTitle: "The sums",
  bill: ["Price of the home", "Deposit", "Monthly payment", "Price per m²"],
  share: "Share of pay for the home",
  shares: ["A quarter", "A third", "Two fifths"],
  years: "Length of the loan",
  yearsOf: (n) => `${n} years`,
  deposit: "Deposit",
  rate: (r) => `Interest rate: ${r}%`,
  close: "Close",
  notes: (year, rate) => `The price is the median per m² of homes sold in ${year}, new and used (INE). Half cost less, half cost more. The area includes the walls.<br><br>
      If there are two of you, add both pays. Taxes, deeds and insurance are left out. ${rate}<br><br>
      Sizes from studio to 5-bed are the legal minimums (RGEU, article 67). Distances are in a straight line.<br><br>
      Data from INE, DGT, IPMA and OpenStreetMap contributors, through <a href="https://open-data.pt">open-data.pt</a>.`,
};

export const WORDS = { pt, en } satisfies Record<Language, Words>;
