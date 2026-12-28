import type { ReactNode } from "react";
import { Link } from "../router.tsx";
import { council, speech } from "../text.ts";
import type { Messages } from "./pt.tsx";

const { count, euros, roundEuros, shortEuros, percent, span, plural, date } = speech("en");
const organisations = (many: number): string => plural(many, "organisation", "organisations");
const strongEuros = (amount: number): ReactNode => <strong>{shortEuros(amount)}</strong>;
const ECB = <a href="https://www.ecb.europa.eu/euro/banknotes/future_banknotes/selected-design/html/index.en.html">European Central Bank</a>;

export const en: Messages = {
  site: "Follow the money",
  skip: "Skip to the content",
  menu: "Main",
  otherLanguage: "Português",
  searchLink: "Search",
  aboutLink: "About",
  footer: (
    <>
      Lists from Inspeção-Geral de Finanças and IMPIC, served by <a href="https://open-data.pt/">open-data.pt</a>. An independent project, not connected to the Portuguese State.
    </>
  ),
  productPage: (slug) => `https://open-data.pt/product/?slug=${slug}`,
  reading: "Reading the data…",
  failed: "The data could not be read. Check your connection and reload the page.",
  more: (step, left) => `Show ${count(step)} more of ${count(left)}`,
  yearByYear: "Year by year",
  underOneEuro: "<€1",
  wholeEuros: (amount) => `€${amount}`,
  kind: { association: "Association or foundation", company: "Company", other: "Organisation" },
  kinds: { association: "Associations and foundations", company: "Companies", other: "Other organisations" },
  subsidies: (many) => plural(many, "grant", "grants"),
  guarantees: (many) => plural(many, "guarantee", "guarantees"),
  inContracts: (many) => `in ${plural(many, "contract", "contracts")}`,
  others: {
    organisations: (many) => `${count(many)} other organisations`,
    publicBodies: (many) => `${count(many)} other public bodies`,
    buyers: (many) => `${count(many)} other buyers`,
  },

  home: {
    title: "Where public money goes in Portugal",
    question: (picker) => <>Of every €100 the council of {picker} gave, where did it go?</>,
    year: "Year",
    gave: (amount, year, recipients) => (
      <>
        In {year} it gave {strongEuros(amount)} in grants to {organisations(recipients)}. Choose a theme to see who received it.
      </>
    ),
    waived: "Striped: fees the council did not charge.",
    deduced: "This site gives each grant its theme, from what the grant says, and is sometimes wrong.",
    everyone: "See everyone who received, in every year",
    twoColours: "Two colours, two different things",
    support: "Grant",
    supportMeans: "Help for an activity: money, the use of a space or a waived fee.",
    contract: "Contract",
    contractMeans: "Payment for a service, a purchase or building work.",
    bothLegal: (
      <>
        Both are legal and common. <Link href="/pais">See the whole country</Link>
      </>
    ),
  },

  themes: {
    festas: { name: "Festivals and events", about: "Carnival, fairs, local festivals and other events." },
    desporto: { name: "Sport", about: "Clubs, competitions, sports halls and pitches." },
    escolas: { name: "Schools", about: "Meals, after-school activities, nurseries and scholarships." },
    cultura: { name: "Culture and associations", about: "Bands, theatre, museums, churches and local associations." },
    bombeiros: { name: "Fire brigades", about: "Running costs, vehicles, crews and civil protection." },
    social: { name: "Social care and health", about: "Older people, families, disability, housing and health." },
    servicos: { name: "Environment and transport", about: "Waste, water, buses, green spaces and animals." },
    economia: { name: "Economy and tourism", about: "Shops, companies, farming and tourism." },
    taxas: { name: "Fees not charged", about: "Not money handed over: fees and licences the council did not charge, valued in euros." },
    outros: { name: "Other things", about: "What did not fit the other themes, or does not say what it was for." },
  },

  theme: {
    council: (name, year) => `Council of ${council(name).place} · ${year}`,
    gave: (amount, recipients) => (
      <>
        It gave {strongEuros(amount)} to {organisations(recipients)}.
      </>
    ),
    outOf: <>Of every €100 in this theme, who received it?</>,
    everyone: "Everyone who received",
    follow: "Choose a name to see what the money was for.",
    nothing: (year) => `Nothing in this theme in ${year}.`,
  },

  picker: {
    another: ", choose another council",
    label: "Choose the council",
    which: "Which council?",
    close: "Close",
    none: "No council by that name.",
  },

  search: {
    title: "Search",
    heading: "Looking for someone in particular?",
    label: "Name or tax number (NIF) of an association, company or public body",
    tooShort: (letters) => `Type at least ${letters} letters of a word.`,
    partial: "Many names have these words, and only those that received the most were searched. Add another word, such as the town, or use the tax number.",
    nothing: "Nothing found",
    nothingHelp: (
      <>
        Try fewer words, in Portuguese, or the tax number. People who received grants or won contracts in their own name are not on this site:{" "}
        <Link href="/sobre">find out why</Link>.
      </>
    ),
    givers: "Who gives",
    receivers: "Who receives grants or wins contracts",
    onlyGuarantees: "Loan guarantees, not grants",
    supported: (many) => `${organisations(many)} supported`,
  },

  country: {
    title: "The whole country",
    question: <>Of every €100 in public grants in Portugal, who gave them?</>,
    total: (amount, subsidies, recipients, years) => (
      <>
        In all, {strongEuros(amount)} in {count(subsidies)} grants to {organisations(recipients)}, {span(years)}.
      </>
    ),
    years: "Grants in each yearly list",
  },

  notFound: (
    <>
      This number is not in the lists of grants since 2020 and has won no public contracts, or it belongs to a person, whom this site does not show.{" "}
      <Link href="/">Search again</Link>.
    </>
  ),
  start: "Home",
  lost: {
    title: "This page does not exist",
    help: (
      <>
        The address may be incomplete. <Link href="/">Go to the home page</Link> or <Link href="/procurar">search for an organisation</Link>.
      </>
    ),
  },

  recipient: {
    andSupport: "And in grants?",
    received: (amount, subsidies, years) => (
      <>
        It received {strongEuros(amount)} in {plural(subsidies, "public grant", "public grants")}, {span(years)}. Of every €100, who gave it?
      </>
    ),
    alsoContracts: (many) => `It also won ${plural(many, "public contract", "public contracts")}`,
    alsoSupport: (many) => `It also received ${plural(many, "public grant", "public grants")}`,
    whatFor: "What for?",
    noPurpose: "No purpose given",
    decided: (day) => (day === null ? "no decision date" : `decided on ${date(day)}`),
    source: "Official IGF lists, on open-data.pt:",
    listOf: (year) => `${year} list`,
    years: "Value of the grants in each yearly list",
    guaranteed: (many, amount) =>
      `Fundo de Contragarantia Mútuo also reported ${plural(many, "guarantee", "guarantees")} worth ${euros(amount)}. They are guarantees on loans, not money received, and are not in the totals.`,
  },

  contracts: {
    and: "And in public contracts?",
    noneSince: ([many, amount], since) => `Portal BASE counts ${plural(many, "contract", "contracts")} won since 2012, worth ${euros(amount)}, none of them from ${since} on.`,
    none: (since) => `No contracts since ${since}.`,
    won: (amount, contracts, years) => (
      <>
        It won {strongEuros(amount)} in {plural(contracts, "contract", "contracts")}, {span(years)}, to provide services, sell goods or do building work. Of every €100, who
        contracted it?
      </>
    ),
    agreed: "This is the price agreed at signing, not what was paid in the end.",
    shared: (many) => `${many === 1 ? "One contract was" : `${count(many)} contracts were`} won together with others and counts here at its full price.`,
    noBuyer: "Buyer not given",
    each: "Every contract",
    yearOf: "Year of the contracts",
    all: "All",
    noPrice: "No price given",
    noObject: "No description given",
    moreBuyers: (many) => ` and ${many} more`,
    signed: (day) => (day === null ? "no signing date" : `signed on ${date(day)}`),
    wonBy: (many) => `won jointly by ${count(many)}`,
    source: "see it on Portal BASE",
  },

  grantor: {
    kind: "Public body",
    byTheme: "See it by theme, year by year",
    gave: (amount, guarantees, recipients, years) => (
      <>
        It gave {strongEuros(amount)} in {guarantees ? "loan guarantees" : "grants"} to {organisations(recipients)}, {span(years)}. Of every €100, who received it?
      </>
    ),
    guarantee: "A guarantee is not money handed over: it is only paid if the loan fails. These amounts are in none of this site's totals.",
    everyone: "Everyone who received",
    kindOf: "Kind of organisation",
    filter: "Filter by name",
    largest: (many) => (
      <>
        These are the {count(many)} that received the most. Find the others in <Link href="/procurar">Search</Link>.
      </>
    ),
    none: "None by that name.",
    years: "Amount reported in each yearly list",
    missing: (years) => `No grants to organisations in the list of ${years.join(", ")}. There may have been none, or the body may not have reported them.`,
  },

  correction: {
    subsidies:
      "Receiving a public grant is legal and common. The amounts are those each public body reported and may have errors. Not all of it is money: the use of a sports hall, for example, counts too, valued in euros.",
    contracts: "Winning a public contract is legal and common. The amounts are those in Portal BASE and may have errors.",
    ask: "Is something wrong, or do you want to explain an amount? Write to",
  },

  about: {
    title: "About the data",
    body: (since) => (
      <>
        <h2>Where it comes from</h2>
        <p>
          Portuguese law (Lei n.º 64/2013) makes public bodies report the support they give to private parties. Inspeção-Geral de Finanças (IGF), the State's financial
          inspectorate, gathers it in one list a year and publishes it on dados.gov.pt. open-data.pt reads those lists, and this site is made only from what open-data.pt serves:
          each organisation's page is asked for when you open it, and the search and the totals are made again when the site is published.
        </p>
        <p>
          The contracts come from Portal BASE. IMPIC, which regulates public procurement, publishes them on dados.gov.pt, one file a year. Here they are one by one from {since} on;
          for earlier years there is only the number and total value, for those that have won none since.
        </p>
        <p>The names, the purposes and the descriptions of contracts are shown as they were written, in Portuguese.</p>
        <h2>What is not here</h2>
        <ul>
          <li>
            <strong>People.</strong> The official lists name farmers, students and families who were helped, and people who won contracts in their own name. Those lines are neither
            kept nor shown. What a grant or a contract is for is free text: we remove those we recognise as naming the person concerned, but some may slip through. If you see one,
            ask for a correction.
          </li>
          <li>
            <strong>Foreign organisations.</strong> The lists do not tell them apart from people, so those without a Portuguese tax number are left out.
          </li>
          <li>
            <strong>Money between public bodies.</strong> IGF does not publish it in these lists.
          </li>
          <li>
            <strong>Almost all of the Azores government.</strong> According to IGF, most of its bodies do not report.
          </li>
          <li>
            <strong>What was not reported.</strong> An empty year may mean no grants or no report.
          </li>
        </ul>
        <h2>How to read the amounts</h2>
        <ul>
          <li>A grant may be money, the use of a sports hall or a waived fee, valued in euros by whoever gave it.</li>
          <li>The year is that of the list. The decision may be from years before.</li>
          <li>The guarantees of Fundo de Contragarantia Mútuo are not money handed over and are not in the totals.</li>
          <li>A contract's value is the one agreed at signing. A contract won jointly appears at its full price for each winner.</li>
          <li>IGF publishes what each body reported and does not answer for errors or omissions.</li>
          <li>The kind of organisation is worked out from its name and may be wrong.</li>
          <li>
            The themes are not official either: they are worked out from the purpose of each grant or, when that says nothing, from the name of who received it. Some grants will be
            in the wrong one.
          </li>
        </ul>
        <h2>What stands out</h2>
        <p>
          Some councils have a page with their unusual contracts. The rules are always the same: contracts awarded only by their value that pass the law's limit, companies with
          three or more contracts within 5% of that limit, public tenders with one bidder, whoever received at least €20,000 in grants and as much in contracts, and companies with
          at least 90% of their public contracts with one council, from 10 contracts and €200,000.
        </p>
        <p>
          The limits are those of the public contracts code (Código dos Contratos Públicos) at the time. Without asking other companies, for goods and services: €75,000 until 2017,
          €20,000 from 2018 to September 2026 and €75,000 since. For works: €150,000, €30,000 and €150,000. Asking at least three companies, since 2018: €75,000 for goods and
          services and €150,000 for works, which became €130,000 and €1 million in October 2026. Clearing land against fire, the pandemic and the storms of 2026 had rules of their
          own and do not count as above the limit.
        </p>
        <h2>What this site does not say</h2>
        <p>It does not say that anyone did anything wrong. A large amount proves nothing by itself: it may pay for a nursery, a care home or a fire station for a year.</p>
        <h2>The banknote</h2>
        <p>
          It is the design proposal that the European Central Bank chose in December 2026 for the new €100 note. It may still change and is not in circulation. The image belongs to
          the {ECB}, which has no connection to this site.
        </p>
        <h2>Lists used</h2>
      </>
    ),
    rows: (many) => plural(many, "row", "rows"),
  },

  signals: {
    title: (place) => `What stands out in ${place}`,
    lead: (contracts, years) => (
      <>
        We looked at {count(contracts)} contracts the council made with companies and associations, {span(years)}. None of this proves corruption: these are cases worth a question.
      </>
    ),
    open: "Choose a case to see the contract.",
    invite: {
      heading: "Some contracts are worth a question",
      found: (above, alone) => (
        <>
          <strong>{plural(above, "contract", "contracts")}</strong> went over the limit for choosing without a tender. <strong>{count(alone)}</strong> had a single bidder.
        </>
      ),
      go: (place) => `See the cases in ${place}`,
    },
    meaning: "What may explain this?",
    seeContract: "See the contract on Portal BASE",
    seeWinner: "Everything it received from the State",
    limit: "limit",
    limitOf: (limit) => `limit of ${shortEuros(limit)}`,
    caution:
      "Fixed rules choose these cases, from what the council registered on Portal BASE and reported to IGF. The register may have mistakes. They do not say that anyone did anything wrong.",
    above: {
      heading: (many) => `${plural(many, "contract", "contracts")} went over the limit`,
      rule: "A small contract can be awarded without a tender, but only up to a limit.",
      meaning:
        "The reason or the way of choosing may have been registered wrongly, or there was another legal reason that was not written down. The limit is the one for the reason the council registered.",
    },
    aboveCase: ({ price, limit = 0 }, name) => (
      <>
        A contract of <strong>{roundEuros(price)}</strong> with {name}. The limit was <strong>{shortEuros(limit)}</strong>.
      </>
    ),
    next: {
      heading: (many) => `${plural(many, "company", "companies")} came just under the limit several times`,
      rule: "An amount just under the limit avoids a more open process.",
      meaning: "The council may set the limit itself as its maximum price, and the company offers nearly that. Once is common. Only companies with three or more are here.",
    },
    nextCase: (many, name) => (
      <>
        {name} won <strong>{plural(many, "contract", "contracts")}</strong> within 5% of the limit.
      </>
    ),
    nextOverall: (contracts, checked) => `In all, ${count(contracts)} of the ${count(checked)} contracts awarded by their value were.`,
    alone: {
      heading: (many) => `${plural(many, "contract", "contracts")} had a single bidder`,
      rule: "In a tender with nobody else, no other offer pushes the price down.",
      meaning: "Some work is done by few companies, and some prices interest nobody else. The register may also leave bidders out.",
    },
    aloneCase: ({ price, full }, name) => (
      <>
        Only {name} made an offer, and it won <strong>{roundEuros(price)}</strong>
        {full ? ", the most the council would pay" : ""}.
      </>
    ),
    aloneOverall: (alone, tenders) => `It happened in ${count(alone)} of the ${count(tenders)} contracts by public tender that say who bid.`,
    context: "For context",
    contextMeans: "This is common in a small place. By itself, it raises no doubts.",
    both: {
      heading: (many) => `${plural(many, "organisation receives", "organisations receive")} grants and also win contracts`,
      rule: (years) =>
        `With at least €20,000 on each side, ${span(years)}. An association may have a grant for what it does and, apart from that, provide the council with a service.`,
    },
    bothCase: ({ given, paid }, name) => (
      <>
        {name} received <strong>{shortEuros(given[1])}</strong> in grants and <strong>{shortEuros(paid[1])}</strong> in contracts.
      </>
    ),
    nearlyAll: {
      heading: (many) => `${plural(many, "company wins", "companies win")} nearly everything from this council`,
      rule: "Only public contracts count. What the company does for private customers is not known.",
    },
    nearlyAllCase: ({ here, everywhere }, name) => (
      <>
        {name} won <strong>{percent(here[1], everywhere[1])}</strong> of its {shortEuros(everywhere[1])} in public contracts here.
      </>
    ),
  },
};
