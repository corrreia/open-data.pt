/** Everything the page says. A text missing in one of the languages does not compile. */
import type { Language } from "./language.ts";

const number = (locale: string): ((n: number) => string) => {
  const f = new Intl.NumberFormat(locale, { useGrouping: "always" });
  return (n) => f.format(n);
};
/** `2026-09` as a month in words. */
export const monthIn =
  (locale: string, options: Intl.DateTimeFormatOptions) =>
  (m: string): string =>
    new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options }).format(new Date(`${m}-01`));
const pt = number("pt-PT");
const en = number("en-GB");
const SITE = '<a href="https://open-data.pt" target="_blank" rel="noopener">open-data.pt</a>';

const PT = {
  lang: "pt-PT",
  page: "em cada 10",
  other: "EN",
  otherLabel: "Read in English",
  of: (n: number) => (n ? `${n} em cada 10` : "Quase zero"),
  over: (n: number) => `10 camas, ${n} doentes`,
  urgency: (n: number): string => (n === 1 ? "pessoas na urgência era um caso pouco urgente" : "pessoas na urgência eram casos pouco urgentes"),
  consultation: (n: number) => `pessoas ${n === 1 ? "esperou" : "esperaram"} mais do que o prazo pela primeira consulta no hospital`,
  doctor: (n: number) => `pessoas da zona ${n === 1 ? "teve" : "tiveram"} consulta no centro de saúde este ano`,
  family: (n: number) => `pessoas da zona ${n === 1 ? "tem" : "têm"} médico de família`,
  weight: () => "adultos em Portugal têm peso a mais",
  back: () => "pessoas em Portugal têm dores nas costas",
  smoke: (n: number) => `pessoas em Portugal ${n === 1 ? "fuma" : "fumam"}`,
  whole: "Portugal inteiro",
  national: {
    weight: (p: number, y: number) => `${p}% de quem tem 18 anos ou mais, em ${y}. Dados do INE.`,
    back: (p: number, y: number) => `${p}% de quem tem 15 anos ou mais, em ${y}. É o problema crónico mais comum. Dados do INE.`,
    smoke: (p: number, y: number) => `${p}% de quem tem 15 anos ou mais, em ${y}. Dados do INE.`,
  },
  beds: () => "camas estão ocupadas",
  bedsOver: "Há mais doentes do que camas",
  surgery: (n: number): string =>
    n === 1 ? "pessoas espera por cirurgia há mais de\u00a0180\u00a0dias, o prazo máximo" : "pessoas esperam por cirurgia há mais de\u00a0180\u00a0dias, o prazo máximo",
  births: (n: number): string => (n === 1 ? "bebés nasce por cesariana" : "bebés nascem por cesariana"),
  compare: (here: number, there: number) => `${here}% aqui, ${there}% no país.`,
  count: {
    urgency: (n: number) => `Entram ${pt(n)} pessoas por dia.`,
    beds: (n: number) => `O hospital tem ${pt(n)} camas.`,
    surgery: (n: number) => `Há ${pt(n)} pessoas à espera.`,
    family: (n: number, m: string) => `${pt(n)} pessoas estão à espera de um. Dados de ${monthIn("pt-PT", { month: "long" })(m)}.`,
    doctor: (_: number, m: string) => `De janeiro a ${monthIn("pt-PT", { month: "long" })(m)}.`,
    births: (n: number) => (n === 1 ? "Nasce 1 bebé por dia." : `Nascem ${pt(n)} bebés por dia.`),
  },
  noColour: (n: number) => `Não conta ${n}% das pessoas, sem triagem registada.`,
  old: (m: string) => `Valor de ${monthIn("pt-PT", { month: "long" })(m)}.`,
  choose: "Escolher outro hospital",
  pickerTitle: "Escolhe um hospital",
  search: "Nome ou cidade",
  none: "Nenhum hospital com esse nome.",
  close: "Fechar",
  source: (m: string, year: number) =>
    `<p>Todos os dados são lidos em ${SITE}. Os dos hospitais são do SNS, de janeiro a ${m}. A lista de cirurgia é a do fim desse mês. Saem com cerca de três meses de atraso.</p><p>Excesso de peso, dores nas costas e tabaco vêm do <a href="https://www.ine.pt" target="_blank" rel="noopener">Inquérito Nacional de Saúde ${year}, do INE</a>. O médico de família vem do <a href="https://transparencia.sns.gov.pt/explore/dataset/inscritoscuidadosdesaudeprimarios/" target="_blank" rel="noopener">Portal da Transparência do SNS</a>.</p><p>Cada nome junta os hospitais da mesma unidade do SNS. Só há dados do continente.</p>`,
};

type Words = typeof PT;

const EN: Words = {
  lang: "en-GB",
  page: "in every 10",
  other: "PT",
  otherLabel: "Ler em português",
  of: (n: number) => (n ? `${n} in every 10` : "Almost zero"),
  over: (n: number) => `10 beds, ${n} patients`,
  urgency: (n: number): string => (n === 1 ? "people in the emergency room was a less urgent case" : "people in the emergency room were less urgent cases"),
  consultation: () => "people waited past the time limit for their first hospital appointment",
  doctor: () => "people in the area have seen a doctor at the health centre this year",
  family: () => "people in the area have a family doctor",
  weight: () => "adults in Portugal are overweight",
  back: () => "people in Portugal have back pain",
  smoke: (n: number) => `people in Portugal ${n === 1 ? "smokes" : "smoke"}`,
  whole: "All of Portugal",
  national: {
    weight: (p: number, y: number) => `${p}% of those aged 18 or over, in ${y}. Data from INE.`,
    back: (p: number, y: number) => `${p}% of those aged 15 or over, in ${y}. It is the most common long-term problem. Data from INE.`,
    smoke: (p: number, y: number) => `${p}% of those aged 15 or over, in ${y}. Data from INE.`,
  },
  beds: () => "beds are taken",
  bedsOver: "There are more patients than beds",
  surgery: (n: number): string => `people ${n === 1 ? "has" : "have"} waited for surgery for over 180\u00a0days, the maximum`,
  births: (n: number): string => (n === 1 ? "babies is born by caesarean" : "babies are born by caesarean"),
  compare: (here: number, there: number) => `${here}% here, ${there}% in the country.`,
  count: {
    urgency: (n: number) => `${en(n)} people come in every day.`,
    beds: (n: number) => `The hospital has ${en(n)} beds.`,
    surgery: (n: number) => `${en(n)} people are waiting.`,
    family: (n: number, m: string) => `${en(n)} people are waiting for one. Figures for ${monthIn("en-GB", { month: "long" })(m)}.`,
    doctor: (_: number, m: string) => `January to ${monthIn("en-GB", { month: "long" })(m)}.`,
    births: (n: number) => (n === 1 ? "1 baby is born every day." : `${en(n)} babies are born every day.`),
  },
  noColour: (n: number) => `Leaves out ${n}% of people, whose triage is not on record.`,
  old: (m: string) => `Figure for ${monthIn("en-GB", { month: "long" })(m)}.`,
  choose: "Choose another hospital",
  pickerTitle: "Choose a hospital",
  search: "Name or city",
  none: "No hospital by that name.",
  close: "Close",
  source: (m: string, year: number) =>
    `<p>All the data is read from ${SITE}. The hospital figures are from the SNS, January to ${m}. The surgery list is the one at the end of that month. They come out about three months late.</p><p>Weight, back pain and smoking come from <a href="https://www.ine.pt" target="_blank" rel="noopener">INE's National Health Survey ${year}</a>. Family doctors come from <a href="https://transparencia.sns.gov.pt/explore/dataset/inscritoscuidadosdesaudeprimarios/" target="_blank" rel="noopener">SNS Transparência</a>.</p><p>Each name covers all the hospitals of one SNS unit. There is data for the mainland only.</p>`,
};

export const WORDS = { pt: PT, en: EN } satisfies Record<Language, Words>;
