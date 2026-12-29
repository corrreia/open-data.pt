/**
 * Makes `public/data.json`, the only data the page reads, from open-data.pt and nothing else:
 * `pnpm --filter @open-data-pt/saude bake`. It is built with the site and never checked in.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { type Hospital, LOCAL, type Local, type SiteData, type Survey } from "./src/format.ts";

/** open-data.pt, or a kernel run with `pnpm dev` when `OPEN_DATA_API` names one. */
const API = `${process.env["OPEN_DATA_API"] ?? "https://open-data.pt"}/api/products`;

async function read<Row>(path: string): Promise<Row[]> {
  const answer = await fetch(`${API}/${path}`);
  if (!answer.ok) throw new Error(`${path} answered ${answer.status}`);
  // SAFETY: each caller names the columns it reads, and a figure that is missing fails the checks below.
  const body = (await answer.json()) as { data: Row[] };
  if (!body.data.length) throw new Error(`${path} is empty`);
  return body.data;
}

const TRIAGE = "no_de_atendimentos_em_urgencia_su_triagem_manchester_";
const GREEN = `${TRIAGE}verde`;
const BLUE = `${TRIAGE}azul`;
const COLOURS = [`${TRIAGE}vermelha`, `${TRIAGE}laranja`, `${TRIAGE}amarela`, GREEN, BLUE, `${TRIAGE}branca`] as const;
const NO_COLOUR = "no_de_atendimentos_em_sem_triagem_manchester";

/** A hospital's row for one month. The source leaves a figure out when a hospital has not sent it. */
type Monthly<Column extends string> = { tempo: string; instituicao: string } & Partial<Record<Column, number | null>>;

interface HealthCentre {
  tempo: string;
  entidade: string;
  no_utentes_pelo_menos_1_consulta_medicas_presencial_ou_nao_presencial_1_ano: number;
  taxa_de_utilizacao_global_de_consultas_medicas_1_ano: number;
}

interface DoctorList {
  periodo: string;
  uls: string;
  nacionalidade: string;
  inscritos_em_csp_elegiveis_c_mdf_atribuido: number;
  inscritos_em_csp_elegiveis_s_mdf_atribuido: number;
}

interface Point {
  eventTime: string;
  value: number;
  dimensions: Record<string, string>;
}

/** The text that names a unit in the source, our id and short name for it, its hospitals, and the latitude that puts it in order from north to south. */
const UNITS: [match: string, id: string, name: string, sites: string, latitude: number][] = [
  ["Nordeste", "braganca", "Bragança", "Bragança, Macedo de Cavaleiros e Mirandela", 41.8],
  ["Alto Minho", "viana", "Viana do Castelo", "Viana do Castelo e Ponte de Lima", 41.7],
  ["Braga", "braga", "Braga", "Hospital de Braga", 41.57],
  ["Barcelos", "barcelos", "Barcelos", "Hospital Santa Maria Maior", 41.53],
  ["Alto Ave", "guimaraes", "Guimarães", "Hospital da Senhora da Oliveira", 41.44],
  ["Médio Ave", "famalicao", "Famalicão", "Famalicão e Santo Tirso", 41.41],
  ["Póvoa", "povoa", "Póvoa de Varzim", "Póvoa de Varzim e Vila do Conde", 41.38],
  ["Trás-os-Montes", "vila-real", "Vila Real", "Vila Real, Chaves e Lamego", 41.31],
  ["Tâmega", "penafiel", "Penafiel", "Penafiel e Amarante", 41.2],
  ["Matosinhos", "matosinhos", "Matosinhos", "Hospital Pedro Hispano", 41.19],
  ["Gentil - Porto", "ipo-porto", "IPO do Porto", "Instituto Português de Oncologia", 41.183],
  ["São João", "sao-joao", "São João", "Hospital de São João, no Porto, e Valongo", 41.181],
  ["Santo António", "santo-antonio", "Santo António", "Hospital de Santo António, no Porto, e Centro Materno-Infantil do Norte", 41.147],
  ["Gaia", "gaia", "Gaia", "Gaia e Espinho", 41.1],
  ["Douro e Vouga", "feira", "Santa Maria da Feira", "Feira, São João da Madeira e Oliveira de Azeméis", 40.93],
  ["Dão-Lafões", "viseu", "Viseu", "Viseu e Tondela", 40.65],
  ["Aveiro", "aveiro", "Aveiro", "Aveiro, Águeda e Estarreja", 40.63],
  ["Guarda", "guarda", "Guarda", "Guarda e Seia", 40.53],
  ["Cova da Beira", "covilha", "Covilhã", "Covilhã e Fundão", 40.27],
  ["Gentil - Centro", "ipo-coimbra", "IPO de Coimbra", "Instituto Português de Oncologia", 40.218],
  ["Saúde de Coimbra", "coimbra", "Coimbra", "Hospitais da Universidade, Covões e Pediátrico", 40.217],
  ["Baixo Mondego", "figueira", "Figueira da Foz", "Hospital Distrital da Figueira da Foz", 40.13],
  ["Castelo Branco", "castelo-branco", "Castelo Branco", "Hospital Amato Lusitano", 39.82],
  ["Leiria", "leiria", "Leiria", "Leiria, Pombal e Alcobaça", 39.74],
  ["Médio Tejo", "abrantes", "Abrantes", "Abrantes, Tomar e Torres Novas", 39.46],
  ["Oeste", "oeste", "Caldas e Torres Vedras", "Caldas da Rainha, Torres Vedras e Peniche", 39.4],
  ["Alto Alentejo", "portalegre", "Portalegre", "Portalegre e Elvas", 39.29],
  ["Lezíria", "santarem", "Santarém", "Hospital Distrital de Santarém", 39.24],
  ["Estuário do Tejo", "vila-franca", "Vila Franca de Xira", "Hospital de Vila Franca de Xira", 38.98],
  ["Loures", "loures", "Loures", "Hospital Beatriz Ângelo", 38.82],
  ["Santa Maria", "santa-maria", "Santa Maria", "Santa Maria e Pulido Valente, em Lisboa", 38.75],
  ["Amadora", "amadora", "Amadora-Sintra", "Hospital Fernando Fonseca", 38.744],
  ["Gentil - Lisboa", "ipo-lisboa", "IPO de Lisboa", "Instituto Português de Oncologia", 38.739],
  ["Cascais", "cascais", "Cascais", "Hospital de Cascais", 38.73],
  ["São José", "sao-jose", "São José", "São José, Estefânia, Curry Cabral, Santa Marta, Capuchos e Alfredo da Costa", 38.72],
  ["Lisboa Ocidental", "sao-francisco", "São Francisco Xavier", "São Francisco Xavier, Egas Moniz e Santa Cruz", 38.71],
  ["Almada", "almada", "Almada", "Hospital Garcia de Orta", 38.67],
  ["Arco Ribeirinho", "barreiro", "Barreiro", "Barreiro e Montijo", 38.65],
  ["Alentejo Central", "evora", "Évora", "Hospital do Espírito Santo", 38.57],
  ["Arrábida", "setubal", "Setúbal", "São Bernardo e Outão", 38.53],
  ["Litoral Alentejano", "santiago", "Santiago do Cacém", "Hospital do Litoral Alentejano", 38.04],
  ["Baixo Alentejo", "beja", "Beja", "Hospital José Joaquim Fernandes", 38.01],
  ["Algarve", "algarve", "Faro e Portimão", "Faro, Portimão e Lagos", 37.02],
];

/** The health centres of each unit are named apart from its hospitals, some of them in other words. */
const CENTRES = new Map([
  ["Dão-Lafões", "Viseu Dão-Lafões"],
  ["Saúde de Coimbra", "ULS Coimbra"],
  ["Aveiro", "Região de Aveiro"],
  ["Leiria", "Região de Leiria"],
]);
const CENTRE_DOCTORS = new Map([["Saúde de Coimbra", "Coimbra"]]);
/** The areas with health centres: every unit but Cascais and the three cancer institutes. */
const AREAS = 39;

const consultations = (what: string): Promise<Point[]> => read<Point>(`sns-first-consultations-within-target-no-primeiras-ce-${what}-series/series?limit=1000`);

const [triage, attendances, beds, surgery, births, prompt, seen, centres, doctors] = await Promise.all([
  read<Monthly<(typeof COLOURS)[number] | typeof NO_COLOUR>>("sns-emergency-triage/records/all"),
  read<Monthly<"total_urgencias">>("sns-hospital-emergency-attendances/records/all"),
  read<Monthly<"taxa_anual_de_ocupacao_em_internamento" | "lotacao_praticada">>("sns-hospital-occupancy/records/all"),
  read<Monthly<"no_de_doentes_inscritos_sigic" | "no_de_doentes_inscritos_dentro_do_tmrg_sigic">>("sns-surgery-waiting-target/records/all"),
  read<Monthly<"no_de_partos" | "no_de_cesarianas">>("sns-births-and-caesareans/records/all"),
  consultations("prestadas-dentro-do-tmrg"),
  consultations("realizadas-com-registo-no-cth"),
  read<HealthCentre>("sns-primary-care-consultation-access/records/all"),
  read<DoctorList>("sns-family-doctor-coverage/records/all"),
]);

const newest = (dates: string[]): string => dates.map((date) => date.slice(0, 7)).reduce((a, b) => (a > b ? a : b));
/** The last month that every hospital list has reached: they do not all come out on the same day. */
const month = [
  ...[triage, attendances, beds, surgery, births].map((rows) => newest(rows.map((r) => r.tempo))),
  ...[prompt, seen].map((rows) => newest(rows.map((r) => r.eventTime))),
].reduce((a, b) => (a < b ? a : b));
const centreMonth = newest(centres.map((r) => r.tempo));
const doctorMonth = newest(doctors.map((r) => r.periodo));

/** Every count but the surgery list is a running total since January: these are the days it covers. */
const days = (Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 1) - Date.UTC(Number(month.slice(0, 4)), 0, 1)) / 86_400_000;
const round = (n: number): number => Math.round(n * 10) / 10;

const totals = new Map<Local, { part: number; all: number }>(LOCAL.map((key) => [key, { part: 0, all: 0 }]));
/** A percentage, which also counts towards the country's. */
function share(key: Local, part: number, all: number): number {
  const total = totals.get(key);
  if (!total || !(all > 0) || !Number.isFinite(part)) throw new Error(`${key}: ${part} of ${all} is not a share`);
  total.part += part;
  total.all += all;
  return round((100 * part) / all);
}

function describe([match, id, name, sites]: (typeof UNITS)[number]): Hospital {
  const hospital: Hospital = { id, name, sites };
  const own = <Row extends { tempo: string; instituicao: string }>(rows: Row[], when = month): Row | undefined =>
    rows.find((r) => r.instituicao.includes(match) && r.tempo.startsWith(when));

  const triaged = own(triage);
  const coloured = COLOURS.reduce((sum, colour) => sum + (triaged?.[colour] ?? 0), 0);
  if (triaged && coloured) {
    const all = coloured + (triaged[NO_COLOUR] ?? 0);
    hospital.urgency = {
      share: share("urgency", (triaged[GREEN] ?? 0) + (triaged[BLUE] ?? 0), coloured),
      count: Math.round((own(attendances)?.total_urgencias ?? all) / days),
      noColour: round((100 * (triaged[NO_COLOUR] ?? 0)) / all),
    };
  }

  // The rate is the year's so far, so an earlier month stands in for one that a hospital has not sent.
  const occupied = beds
    .filter((r) => r.instituicao.includes(match) && r.tempo.slice(0, 7) <= month && r.taxa_anual_de_ocupacao_em_internamento)
    .sort((a, b) => b.tempo.localeCompare(a.tempo))[0];
  if (occupied?.taxa_anual_de_ocupacao_em_internamento && occupied.lotacao_praticada) {
    const [rate, places] = [occupied.taxa_anual_de_ocupacao_em_internamento, occupied.lotacao_praticada];
    hospital.beds = { share: share("beds", (rate * places) / 100, places), count: places };
    const from = occupied.tempo.slice(0, 7);
    if (from !== month) hospital.beds.month = from;
  }

  const [onTime, attended] = [prompt, seen].map((points) => points.find((p) => p.eventTime.startsWith(month) && p.dimensions["instituicao"]?.includes(match))?.value);
  if (onTime !== undefined && attended) hospital.consultation = { share: share("consultation", attended - onTime, attended) };

  const centre = centres.find((r) => r.tempo.startsWith(centreMonth) && r.entidade.includes(CENTRES.get(match) ?? match));
  if (centre) {
    const went = centre.no_utentes_pelo_menos_1_consulta_medicas_presencial_ou_nao_presencial_1_ano;
    const registered = (100 * went) / centre.taxa_de_utilizacao_global_de_consultas_medicas_1_ano;
    hospital.doctor = { share: share("doctor", went, registered), count: went, month: centreMonth };
  }

  // One row for Portuguese people and one for foreigners. Like the source's own rate, it leaves out who chose to have no family doctor.
  const lists = doctors.filter((r) => r.periodo.startsWith(doctorMonth) && r.uls.includes(CENTRE_DOCTORS.get(match) ?? match));
  if (lists.length) {
    if (new Set(lists.map((r) => r.nacionalidade)).size !== 2 || lists.length !== 2) throw new Error(`${name}: ${lists.length} rows of family doctors`);
    const have = lists.reduce((sum, r) => sum + r.inscritos_em_csp_elegiveis_c_mdf_atribuido, 0);
    const wait = lists.reduce((sum, r) => sum + r.inscritos_em_csp_elegiveis_s_mdf_atribuido, 0);
    hospital.family = { share: share("family", have, have + wait), count: wait, month: doctorMonth };
  }

  const waiting = own(surgery);
  if (waiting?.no_de_doentes_inscritos_sigic && waiting.no_de_doentes_inscritos_dentro_do_tmrg_sigic != null) {
    const listed = waiting.no_de_doentes_inscritos_sigic;
    hospital.surgery = { share: share("surgery", listed - waiting.no_de_doentes_inscritos_dentro_do_tmrg_sigic, listed), count: listed };
  }

  const born = own(births);
  if (born?.no_de_partos) hospital.births = { share: share("births", born.no_de_cesarianas ?? 0, born.no_de_partos), count: Math.round(born.no_de_partos / days) };
  return hospital;
}

/** The whole country's value in INE's latest National Health Survey, for both sexes and every kind of area. */
async function survey(product: string): Promise<Survey> {
  // An answer stops at 1000 points and starts with the oldest; the survey is done every six years.
  const points = await read<Point>(`${product}-series/series?limit=1000&from=${new Date().getFullYear() - 7}-01-01T00:00:00Z`);
  const whole = points.filter(
    ({ dimensions: { geography, ...others } }) => geography === "Portugal" && Object.values(others).every((value) => value === "HM" || value === "Total"),
  );
  const latest = whole.toSorted((a, b) => b.eventTime.localeCompare(a.eventTime))[0];
  if (!latest || whole.filter((p) => p.eventTime === latest.eventTime).length !== 1) throw new Error(`${product} has no single value for Portugal`);
  return { share: latest.value, year: Number(latest.eventTime.slice(0, 4)) };
}

const hospitals = UNITS.toSorted((a, b) => b[4] - a[4]).map(describe);
for (const key of ["family", "doctor"] as const) {
  const found = hospitals.filter((h) => h[key]).length;
  if (found !== AREAS) throw new Error(`${key}: ${found} areas, not ${AREAS}`);
}
const ofCountry = (key: Local): number => {
  const { part, all } = totals.get(key) ?? { part: 0, all: 0 };
  if (!all) throw new Error(`No hospital has ${key}`);
  return round((100 * part) / all);
};
// INE refused every request for the smoking figure on the site's first days. Until the API has it, the site leaves that poster out.
const smoking = (await fetch(`${API}/ine-smokers-series`)).status !== 404;
if (!smoking) console.warn("The API has no smoking figure yet: the site goes without that poster");
const [weight, back, smoke] = await Promise.all([survey("ine-overweight-population"), survey("ine-chronic-back-pain"), smoking ? survey("ine-smokers") : undefined]);
const data: SiteData = {
  month,
  national: { weight, back, smoke },
  country: {
    urgency: ofCountry("urgency"),
    consultation: ofCountry("consultation"),
    surgery: ofCountry("surgery"),
    beds: ofCountry("beds"),
    births: ofCountry("births"),
    family: ofCountry("family"),
    doctor: ofCountry("doctor"),
  },
  hospitals,
};

const target = new URL("public/data.json", import.meta.url);
mkdirSync(new URL(".", target), { recursive: true });
writeFileSync(target, JSON.stringify(data));
console.log(`${hospitals.length} hospitals to ${month}`, data.country, data.national);
