import type { ReactNode } from "react";
import type { Contracts, Kind } from "../format.ts";
import { Link } from "../router.tsx";
import { council, speech } from "../text.ts";
import type { GivenAndPaid, NearlyAll, SignalContract } from "../signals.ts";
import type { Theme } from "../theme.ts";

const { count, euros, shortEuros, saidEuros, percent, span, plural, date } = speech("pt");
const organisations = (many: number): string => plural(many, "organização", "organizações");
const strongEuros = (amount: number): ReactNode => <strong>{saidEuros(amount)}</strong>;
const ECB = <a href="https://www.ecb.europa.eu/euro/banknotes/future_banknotes/selected-design/html/index.en.html">Banco Central Europeu</a>;

/** The Portuguese text, and the shape every other language follows. */
export const pt = {
  site: "Siga o dinheiro",
  skip: "Saltar para o conteúdo",
  menu: "Principal",
  /** The link to the other language, written in that language. */
  otherLanguage: "English",
  searchLink: "Procurar",
  aboutLink: "Sobre",
  footer: (
    <>
      Listas da Inspeção-Geral de Finanças e do IMPIC, servidas por <a href="https://open-data.pt/pt/">open-data.pt</a>. Projeto independente, sem ligação ao Estado.
    </>
  ),
  productPage: (slug: string): string => `https://open-data.pt/pt/product/?slug=${slug}`,
  reading: "A ler os dados…",
  failed: "Não foi possível ler os dados. Verifique a ligação e atualize a página.",
  more: (step: number, left: number): string => `Mostrar mais ${count(step)} de ${count(left)}`,
  yearByYear: "Ano a ano",
  underOneEuro: "<1 €",
  wholeEuros: (amount: number): string => `${amount} €`,
  kind: { association: "Associação ou fundação", company: "Empresa", other: "Entidade" } satisfies Record<Kind, string>,
  kinds: { association: "Associações e fundações", company: "Empresas", other: "Outras entidades" } satisfies Record<Kind, string>,
  subsidies: (many: number): string => plural(many, "apoio", "apoios"),
  guarantees: (many: number): string => plural(many, "garantia", "garantias"),
  inContracts: (many: number): string => `em ${plural(many, "contrato", "contratos")}`,
  others: {
    organisations: (many: number): string => `Outras ${count(many)} organizações`,
    publicBodies: (many: number): string => `Outras ${count(many)} entidades públicas`,
    buyers: (many: number): string => `Outros ${count(many)} compradores`,
  },

  home: {
    title: "Para onde vai o dinheiro público",
    question: (picker: ReactNode, name: string): ReactNode => (
      <>
        De cada 100&nbsp;€ que a câmara {council(name).of} {picker} deu, para onde foram?
      </>
    ),
    year: "Ano",
    gave: (amount: number, year: number, recipients: number): ReactNode => (
      <>
        Em {year} deu {strongEuros(amount)} em apoios a {organisations(recipients)}. Escolha um tema para ver quem recebeu.
      </>
    ),
    waived: "Às riscas: taxas que a câmara não cobrou.",
    deduced: "O tema é dado por este site, pelo texto de cada apoio, e às vezes falha.",
    everyone: "Ver todos os que receberam, em todos os anos",
    twoColours: "Duas cores, duas coisas diferentes",
    support: "Apoio",
    supportMeans: "Uma ajuda a uma atividade: dinheiro, um espaço ou uma isenção.",
    contract: "Contrato",
    contractMeans: "O pagamento de um serviço, de uma compra ou de uma obra.",
    bothLegal: (
      <>
        Os dois são legais e comuns. <Link href="/pais">Ver o país inteiro</Link>
      </>
    ),
  },

  themes: {
    festas: { name: "Festas e eventos", about: "Carnaval, feiras, festas populares e outros eventos." },
    desporto: { name: "Desporto", about: "Clubes, provas, pavilhões e relvados." },
    escolas: { name: "Escolas", about: "Refeições, atividades depois das aulas, creches e bolsas." },
    cultura: { name: "Cultura e associações", about: "Bandas, teatro, museus, igrejas e coletividades." },
    bombeiros: { name: "Bombeiros", about: "Funcionamento, viaturas, equipas e proteção civil." },
    social: { name: "Apoio social e saúde", about: "Idosos, famílias, deficiência, habitação e saúde." },
    servicos: { name: "Ambiente e transportes", about: "Lixo, água, autocarros, espaços verdes e animais." },
    economia: { name: "Economia e turismo", about: "Comércio, empresas, agricultura e turismo." },
    taxas: { name: "Taxas não cobradas", about: "Não é dinheiro entregue: são taxas e licenças que a câmara não cobrou, avaliadas em euros." },
    outros: { name: "Outras coisas", about: "O que não coube nos outros temas ou não diz para que foi." },
  } satisfies Record<Theme, { name: string; about: string }>,

  theme: {
    council: (name: string, year: number): string => `Câmara ${council(name).of} ${council(name).place} · ${year}`,
    gave: (amount: number, recipients: number): ReactNode => (
      <>
        Foram {strongEuros(amount)} para {organisations(recipients)}.
      </>
    ),
    outOf: <>De cada 100&nbsp;€ deste tema, quem recebeu?</>,
    everyone: "Todos os que receberam",
    follow: "Escolha um nome para ver para que serviu o dinheiro.",
    nothing: (year: number): string => `Nada neste tema em ${year}.`,
  },

  picker: {
    another: ", escolher outra câmara",
    label: "Escolher a câmara",
    which: "Qual é a sua câmara?",
    close: "Fechar",
    none: "Nenhuma câmara com esse nome.",
  },

  search: {
    title: "Procurar",
    heading: "Procura alguém em concreto?",
    label: "Nome ou NIF de uma associação, empresa ou entidade pública",
    tooShort: (letters: number): string => `Escreva pelo menos ${letters} letras de uma palavra.`,
    partial: "Há muitos nomes com estas palavras e só se procurou entre os que mais receberam. Junte outra palavra, como a terra, ou use o NIF.",
    nothing: "Nada encontrado",
    nothingHelp: (
      <>
        Experimente menos palavras ou o NIF. Quem recebeu ou ganhou contratos como pessoa singular não aparece neste site: <Link href="/sobre">saiba porquê</Link>.
      </>
    ),
    givers: "Quem dá",
    receivers: "Quem recebe apoios ou ganha contratos",
    onlyGuarantees: "Garantias a empréstimos, não apoios",
    supported: (many: number): string => plural(many, "organização apoiada", "organizações apoiadas"),
  },

  country: {
    title: "O país inteiro",
    question: <>De cada 100&nbsp;€ de apoios em Portugal, quem os deu?</>,
    total: (amount: number, subsidies: number, recipients: number, years: number[]): ReactNode => (
      <>
        Foram {strongEuros(amount)} em {count(subsidies)} apoios a {organisations(recipients)}, {span(years)}.
      </>
    ),
    years: "Apoios em cada lista anual",
  },

  notFound: (
    <>
      Este número não aparece nas listas de apoios de 2020 em diante nem ganhou contratos públicos, ou é de uma pessoa singular, que este site não mostra.{" "}
      <Link href="/">Fazer outra pesquisa</Link>.
    </>
  ),
  start: "Início",
  lost: {
    title: "Esta página não existe",
    help: (
      <>
        O endereço pode estar incompleto. <Link href="/">Ir para o início</Link> ou <Link href="/procurar">procurar uma organização</Link>.
      </>
    ),
  },

  recipient: {
    andSupport: "E em apoios?",
    received: (amount: number, subsidies: number, years: number[]): ReactNode => (
      <>
        Recebeu {strongEuros(amount)} em {plural(subsidies, "apoio público", "apoios públicos")}, {span(years)}. De cada 100&nbsp;€, quem os deu?
      </>
    ),
    alsoContracts: (many: number): string => `Também ganhou ${plural(many, "contrato público", "contratos públicos")}`,
    alsoSupport: (many: number): string => `Também recebeu ${plural(many, "apoio público", "apoios públicos")}`,
    whatFor: "Para quê?",
    noPurpose: "Sem finalidade indicada",
    decided: (day: string | null): string => `decisão ${day === null ? "sem data" : date(day)}`,
    source: "Listas oficiais da IGF, no open-data.pt:",
    listOf: (year: number): string => `lista de ${year}`,
    years: "Valor dos apoios em cada lista anual",
    guaranteed: (many: number, amount: number): string =>
      `O Fundo de Contragarantia Mútuo declarou também ${plural(many, "garantia", "garantias")} no valor de ${euros(amount)}. São garantias a empréstimos, não dinheiro recebido, e não entram nas somas.`,
  },

  contracts: {
    and: "E em contratos públicos?",
    noneSince: ([many, amount]: Contracts, since: number): string =>
      `O Portal BASE conta ${plural(many, "contrato ganho", "contratos ganhos")} desde 2012, no valor de ${euros(amount)}, nenhum de ${since} em diante.`,
    none: (since: number): string => `Nenhum contrato desde ${since}.`,
    won: (amount: number, contracts: number, years: number[]): ReactNode => (
      <>
        Ganhou {strongEuros(amount)} em {plural(contracts, "contrato", "contratos")}, {span(years)}, para prestar serviços, vender ou fazer obras. De cada 100&nbsp;€, quem os
        contratou?
      </>
    ),
    agreed: "É o valor acordado na assinatura, não o que foi pago no fim.",
    shared: (many: number): string => `${many === 1 ? "Um contrato foi ganho" : `${count(many)} contratos foram ganhos`} em conjunto com outros e conta aqui pelo valor inteiro.`,
    noBuyer: "Comprador não indicado",
    each: "Cada contrato",
    yearOf: "Ano dos contratos",
    all: "Todos",
    noPrice: "Sem preço indicado",
    noObject: "Sem objeto indicado",
    moreBuyers: (many: number): string => ` e mais ${many}`,
    signed: (day: string | null): string => (day === null ? "sem data de assinatura" : `assinado a ${date(day)}`),
    wonBy: (many: number): string => `ganho em conjunto por ${count(many)}`,
    source: "ver no Portal BASE",
  },

  grantor: {
    kind: "Entidade pública",
    byTheme: "Ver por tema, ano a ano",
    gave: (amount: number, guarantees: boolean, recipients: number, years: string[]): ReactNode => (
      <>
        Deu {strongEuros(amount)} em {guarantees ? "garantias a empréstimos" : "apoios"} a {organisations(recipients)}, {span(years)}. De cada 100&nbsp;€, quem os recebeu?
      </>
    ),
    guarantee: "Uma garantia não é dinheiro entregue: só é paga se o empréstimo falhar. Estes valores não entram em nenhuma soma deste site.",
    everyone: "Todos os que receberam",
    kindOf: "Tipo de organização",
    filter: "Filtrar por nome",
    largest: (many: number): ReactNode => (
      <>
        Estão aqui as {count(many)} que mais receberam. As outras encontram-se em <Link href="/procurar">Procurar</Link>.
      </>
    ),
    none: "Nenhuma com esse nome.",
    years: "Valor declarado em cada lista anual",
    missing: (years: number[]): string => `Sem apoios a organizações na lista de ${years.join(", ")}. Pode não ter havido, ou a entidade pode não os ter declarado.`,
  },

  correction: {
    subsidies:
      "Receber um apoio público é legal e comum. Os valores são os que cada entidade pública declarou e podem ter erros. Nem tudo é dinheiro: a cedência de um pavilhão, por exemplo, também conta, avaliada em euros.",
    contracts: "Ganhar um contrato público é legal e comum. Os valores são os do Portal BASE e podem ter erros.",
    ask: "Há um erro, ou quer explicar um valor? Escreva para",
  },

  about: {
    title: "Sobre os dados",
    body: (since: number): ReactNode => (
      <>
        <h2>De onde vêm</h2>
        <p>
          A Lei n.º 64/2013 obriga as entidades públicas a declarar os apoios que dão a privados. A Inspeção-Geral de Finanças (IGF) junta-os numa lista por ano e publica-a no
          dados.gov.pt. O open-data.pt lê essas listas e este site é feito só com o que o open-data.pt serve: a página de cada organização é pedida no momento em que a abre, e a
          pesquisa e os totais são refeitos quando o site é publicado.
        </p>
        <p>
          Os contratos vêm do Portal BASE. O IMPIC publica-os no dados.gov.pt, um ficheiro por ano. Aqui estão um a um de {since} em diante; dos anos anteriores só se mostra a
          contagem e o valor total de quem não ganhou nenhum desde então.
        </p>
        <h2>O que não está aqui</h2>
        <ul>
          <li>
            <strong>Pessoas singulares.</strong> As listas oficiais trazem o nome de agricultores, estudantes e famílias apoiadas, e de quem ganhou contratos em nome próprio. Essas
            linhas não são guardadas nem mostradas. A finalidade de um apoio e o objeto de um contrato são texto livre: retiramos os que reconhecemos que nomeiam a pessoa em causa,
            mas algum pode escapar. Se vir uma, peça a correção.
          </li>
          <li>
            <strong>Entidades estrangeiras.</strong> As listas não as distinguem das pessoas, por isso ficam de fora as que não têm NIF português.
          </li>
          <li>
            <strong>Dinheiro entre entidades públicas.</strong> A IGF não o publica nestas listas.
          </li>
          <li>
            <strong>Quase todo o Governo dos Açores.</strong> Segundo a IGF, a generalidade das suas entidades não declara.
          </li>
          <li>
            <strong>O que não foi declarado.</strong> Um ano em branco pode ser falta de apoios ou falta de declaração.
          </li>
        </ul>
        <h2>Como ler os valores</h2>
        <ul>
          <li>Um apoio pode ser dinheiro, a cedência de um pavilhão ou a isenção de uma taxa, avaliadas em euros por quem deu.</li>
          <li>O ano é o da lista. A decisão pode ser de anos antes.</li>
          <li>As garantias do Fundo de Contragarantia Mútuo não são dinheiro entregue e não entram nas somas.</li>
          <li>O valor de um contrato é o acordado na assinatura. Um contrato ganho em conjunto aparece com o valor inteiro em cada vencedor.</li>
          <li>A IGF publica o que cada entidade declarou e não responde por erros ou omissões.</li>
          <li>O tipo de organização é deduzido do nome e pode falhar.</li>
          <li>
            Os temas também não são oficiais: são deduzidos da finalidade de cada apoio ou, quando não diz nada, do nome de quem recebeu. Alguns apoios estarão no tema errado.
          </li>
        </ul>
        <h2>O que salta à vista</h2>
        <p>
          Para algumas câmaras, há uma página com os contratos fora do comum. As regras são sempre as mesmas: contratos escolhidos só pelo valor que passam o limite da lei,
          empresas com três ou mais contratos a menos de 5% desse limite, concursos públicos com um só concorrente, quem recebeu pelo menos 20 mil euros em apoios e outro tanto em
          contratos, e empresas com pelo menos 90% dos contratos públicos numa só câmara, a partir de 10 contratos e 200 mil euros.
        </p>
        <p>
          Os limites são os do Código dos Contratos Públicos em cada altura. Sem consultar outras empresas, para bens e serviços: 75 mil euros até 2017, 20 mil de 2018 a setembro
          de 2026 e 75 mil desde então. Para obras: 150 mil, 30 mil e 150 mil. Com consulta a pelo menos três empresas, desde 2018: 75 mil para bens e serviços e 150 mil para
          obras, que passaram a 130 mil e 1 milhão em outubro de 2026. A limpeza de terrenos contra incêndios, a pandemia e as tempestades de 2026 tiveram regras próprias e não
          contam como acima do limite.
        </p>
        <h2>O que este site não diz</h2>
        <p>Não diz que alguém fez algo errado. Um valor alto, só por si, não prova nada: pode pagar uma creche, um lar ou um quartel de bombeiros durante um ano.</p>
        <h2>A nota</h2>
        <p>
          É a proposta de desenho que o Banco Central Europeu escolheu em dezembro de 2026 para a nova nota de 100&nbsp;€. Ainda pode mudar e não está em circulação. A imagem é do{" "}
          {ECB}, que não tem ligação a este site.
        </p>
        <h2>Listas usadas</h2>
      </>
    ),
    rows: (many: number): string => plural(many, "linha", "linhas"),
  },

  signals: {
    title: (place: string): string => `O que salta à vista em ${place}`,
    lead: (contracts: number, years: number[]): ReactNode => (
      <>
        Cinco perguntas aos {count(contracts)} contratos que a câmara fez com empresas e associações, {span(years)}. Invulgar não quer dizer errado: cada caso traz o contrato, para
        que possa ver por si.
      </>
    ),
    link: (place: string): string => `O que salta à vista nos contratos de ${place}`,
    why: "Porque chama a atenção",
    normal: "O que pode explicar",
    seeContract: "Ver o contrato no Portal BASE",
    limit: (limit: number): string => `limite ${shortEuros(limit)}`,
    caution:
      "Estes casos são escolhidos por regras fixas, a partir do que a câmara registou no Portal BASE e declarou à IGF. O registo pode ter erros. Não dizem que alguém fez algo errado.",
    above: {
      heading: "Acima do limite para escolher sem concurso",
      why: "Uma câmara só pode entregar um contrato diretamente a uma empresa, só por ser de valor baixo, até um certo limite.",
      normal: "O motivo ou o tipo de escolha pode ter sido mal registado, ou havia outra razão legal que não ficou escrita.",
      all: "Ver todos os casos",
    },
    aboveCase: ({ price, limit = 0, signed }: SignalContract, name: ReactNode): ReactNode => (
      <>
        A {signed === null ? "" : date(signed)}, a câmara fez um contrato de {strongEuros(price)} com {name}. O limite para o motivo registado era de {saidEuros(limit)}.
      </>
    ),
    next: {
      heading: "Sempre à beira do limite",
      why: "Um valor mesmo abaixo do limite evita um processo mais aberto. Uma vez é comum. Várias vezes com a mesma empresa merece uma pergunta.",
      normal: "A câmara pode fixar como preço máximo o próprio limite, e a empresa propõe quase isso.",
      all: "Ver todas as empresas com três ou mais",
    },
    nextCase: (many: number, name: ReactNode): ReactNode => (
      <>
        {name} ganhou <strong>{count(many)} contratos</strong> a menos de 5% do limite legal.
      </>
    ),
    nextOverall: (contracts: number, checked: number): string => `Ao todo, foram ${count(contracts)} dos ${count(checked)} contratos escolhidos pelo valor.`,
    alone: {
      heading: "Um concurso, um só concorrente",
      why: "Sem ninguém a competir, não há outra proposta que faça baixar o preço.",
      normal: "Há trabalhos que poucas empresas fazem, ou preços que não interessam a mais ninguém.",
      all: "Ver todos os concursos com um só concorrente",
    },
    aloneCase: ({ price, full }: SignalContract, name: ReactNode): ReactNode => (
      <>
        {name} foi o único concorrente registado e ganhou {strongEuros(price)}
        {full ? ", o preço máximo que a câmara aceitava pagar" : ""}.
      </>
    ),
    aloneOverall: (alone: number, tenders: number): string => `Aconteceu em ${count(alone)} dos ${count(tenders)} contratos por concurso público que indicam os concorrentes.`,
    full: "pelo preço máximo",
    both: {
      heading: "Recebe apoios e também ganha contratos",
      why: "A mesma câmara dá-lhe dinheiro de duas maneiras, que são publicadas em sítios diferentes e raramente se veem juntas.",
      normal: "Uma associação pode ter apoio para a sua atividade e, à parte, prestar um serviço à câmara.",
      all: "Ver todas, com pelo menos 20 mil € de cada lado",
    },
    bothCase: ({ given, paid }: GivenAndPaid, name: ReactNode, years: number[]): ReactNode => (
      <>
        {name} recebeu {strongEuros(given[1])} em apoios e ganhou {strongEuros(paid[1])} em contratos, {span(years)}.
      </>
    ),
    bothDetail: ({ given, paid }: GivenAndPaid): string =>
      `${shortEuros(given[1])} em ${plural(given[0], "apoio", "apoios")} · ${shortEuros(paid[1])} em ${plural(paid[0], "contrato", "contratos")}`,
    nearlyAll: {
      heading: "Quase tudo da mesma câmara",
      why: "Quase tudo o que a empresa ganhou em contratos públicos veio de um só cliente. O que faz para privados não se sabe.",
      normal: "É comum numa empresa pequena da terra, que trabalha perto de casa.",
      all: "Ver todas as empresas",
    },
    nearlyAllCase: ({ here, everywhere }: NearlyAll, name: ReactNode, years: number[]): ReactNode => (
      <>
        {name} ganhou {strongEuros(everywhere[1])} em contratos públicos, {span(years)}. <strong>{percent(here[1], everywhere[1])}</strong> vieram desta câmara.
      </>
    ),
    nearlyAllDetail: ({ here, everywhere }: NearlyAll): string =>
      `${percent(here[1], everywhere[1])} de ${shortEuros(everywhere[1])} · ${plural(here[0], "contrato", "contratos")} com esta câmara`,
  },
};

export type Messages = typeof pt;
