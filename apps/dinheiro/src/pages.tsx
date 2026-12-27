import { type ReactNode, useDeferredValue, useEffect, useRef, useState } from "react";
import { matches, readContracts, readGrantorRecipients, readGrantors, readHome, readRecipient, search, type WonContract } from "./data.ts";
import { askedNif, CONTRACT_YEARS, type Contracts, contractList, type Grantor, type GrantorRecipients, type Kind, plain, SHORT_PREFIX, words, type YearAmounts } from "./format.ts";
import { Note } from "./note.tsx";
import { cameFrom, Link, setQuery, useQuery } from "./router.tsx";
import { cut, type Part } from "./share.ts";
import { council, count, date, euros, KIND, KINDS, plural, readable, shortEuros, span } from "./text.ts";
import { More, RecipientRow, Row, useReading, useTitle, Waiting, Years } from "./ui.tsx";

const ISSUES = "https://github.com/corrreia/open-data.pt/issues/new";
const KIND_ORDER: Kind[] = ["association", "company", "other"];
/** Torres Vedras, until another is chosen. */
const FIRST_COUNCIL = "502173653";
const COUNCIL_KEY = "camara";

export function HomePage() {
  useTitle("Para onde vai o dinheiro público");
  const [nif, setNif] = useState(() => localStorage.getItem(COUNCIL_KEY) ?? FIRST_COUNCIL);
  const reading = useReading("grantors", readGrantors);
  const councils = reading.state === "read" ? reading.content.filter((grantor) => grantor.municipality) : [];
  const chosen = councils.find((grantor) => grantor.nif === nif) ?? councils.find((grantor) => grantor.nif === FIRST_COUNCIL);
  return (
    <>
      <section className="table table-support opening">
        <h1>
          De cada 100&nbsp;€ que a câmara{" "}
          <CouncilPicker
            councils={councils}
            chosen={chosen}
            onChoose={(council) => {
              localStorage.setItem(COUNCIL_KEY, council);
              setNif(council);
            }}
          />{" "}
          deu, quem recebeu?
        </h1>
        {chosen ? <GivenNote key={chosen.nif} grantor={chosen} /> : <Waiting reading={reading} />}
      </section>
      <SearchSection />
      <section>
        <h2>Duas cores, duas coisas diferentes</h2>
        <dl className="meanings">
          <div className="meaning meaning-support">
            <dt>Apoio</dt>
            <dd>Dinheiro, um espaço ou uma isenção que uma entidade pública dá para ajudar uma atividade. Um subsídio a um clube, por exemplo.</dd>
          </div>
          <div className="meaning meaning-contract">
            <dt>Contrato</dt>
            <dd>O pagamento de um serviço, de uma compra ou de uma obra. A empresa que alcatroou a rua, por exemplo.</dd>
          </div>
        </dl>
        <p>
          Os dois são legais e comuns. Aqui vê-se quem deu, quem recebeu e para quê. <Link href="/pais">Ver o país inteiro</Link> ou{" "}
          <Link href="/sobre">saber de onde vêm os dados</Link>.
        </p>
      </section>
    </>
  );
}

function CouncilPicker({ councils, chosen, onChoose }: { councils: Grantor[]; chosen: Grantor | undefined; onChoose: (nif: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [filter, setFilter] = useState("");
  const asked = plain(filter).split(" ").filter(Boolean);
  const listed = councils
    .map((grantor) => ({ nif: grantor.nif, ...council(grantor.name) }))
    .filter(({ place }) => matches(place, asked))
    .toSorted((a, b) => a.place.localeCompare(b.place, "pt"));
  const { of, place } = council(chosen?.name ?? "Município de Torres Vedras");
  const choose = (nif: string): void => {
    onChoose(nif);
    dialog.current?.close();
  };
  return (
    <>
      {of}{" "}
      <button type="button" className="place" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        {place}
        <svg viewBox="0 0 12 8" aria-hidden="true">
          <path d="M1 1.5 6 6.5 11 1.5" />
        </svg>
        <span className="hidden">, escolher outra câmara</span>
      </button>
      <dialog ref={dialog} aria-label="Escolher a câmara" onClose={() => setFilter("")} onClick={(event) => event.target === dialog.current && dialog.current.close()}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (listed[0]) choose(listed[0].nif);
          }}
        >
          <label htmlFor="camara">Qual é a sua câmara?</label>
          <input id="camara" type="search" autoComplete="off" autoFocus value={filter} onChange={(event) => setFilter(event.target.value)} />
          <button type="button" className="close" onClick={() => dialog.current?.close()}>
            Fechar
          </button>
        </form>
        <ul>
          {listed.map((candidate) => (
            <li key={candidate.nif}>
              <button type="button" aria-pressed={candidate.nif === chosen?.nif} onClick={() => choose(candidate.nif)}>
                {candidate.place}
              </button>
            </li>
          ))}
        </ul>
        {listed.length === 0 && <p>Nenhuma câmara com esse nome.</p>}
      </dialog>
    </>
  );
}

const others = (many: number): string => `Outras ${count(many)} organizações`;

/** The note of one giver, with what was given and when said above it. */
function GivenNote({ grantor }: { grantor: Grantor }) {
  const reading = useReading(`given ${grantor.nif}`, () => readGrantorRecipients(grantor.nif));
  if (reading.state !== "read") return <Waiting reading={reading} />;
  if (!reading.content) return null;
  return (
    <>
      <p className="lead">
        Deu <strong>{shortEuros(grantor.total)}</strong> em apoios a {plural(grantor.recipients, "organização", "organizações")}, {span(Object.keys(grantor.byYear))}. Toque num
        nome para seguir o dinheiro.
      </p>
      <Note parts={partsOf(grantor, reading.content)} direction="out" />
    </>
  );
}

/** The largest recipients, and the rest of what was given as one part: the file lists the largest of each kind only. */
function partsOf(grantor: Grantor, given: GrantorRecipients): Part[] {
  const parts = given.recipients.map(([nif, name, amount]): Part => ({ key: nif, name, amount, href: `/recebe/${nif}` }));
  const pieces = cut(parts, () => others(grantor.recipients - 5), `/da/${grantor.nif}#todos`);
  const last = pieces.at(-1);
  if (last?.key === "others") last.amount = grantor.total - pieces.slice(0, -1).reduce((sum, part) => sum + part.amount, 0);
  return pieces;
}

function SearchSection({ page = false }: { page?: boolean }) {
  const query = useQuery();
  const asked = useDeferredValue(query.trim());
  const searching = words(asked).length > 0 || askedNif(asked) !== undefined;
  const Heading = page ? "h1" : "h2";
  return (
    <section className="finder">
      <Heading>Procura alguém em concreto?</Heading>
      <search>
        <label htmlFor="pesquisa">Nome ou NIF de uma associação, empresa ou entidade pública</label>
        <input
          id="pesquisa"
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          autoFocus={page}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="bombeiros torres vedras"
        />
      </search>
      {searching ? <Results query={asked} /> : asked !== "" && <p className="quiet">Escreva pelo menos {SHORT_PREFIX} letras de uma palavra.</p>}
    </section>
  );
}

export function SearchPage() {
  useTitle("Procurar");
  return <SearchSection page />;
}

export function CountryPage() {
  useTitle("O país inteiro");
  const reading = useReading("country", async () => {
    const [grantors, home] = await Promise.all([readGrantors(), readHome()]);
    return { grantors: grantors.filter((grantor) => !grantor.guarantees), home };
  });
  if (reading.state !== "read") return <Waiting reading={reading} />;
  const { grantors, home } = reading.content;
  return (
    <>
      <section className="table table-support opening">
        <h1>De cada 100&nbsp;€ de apoios em Portugal, quem os deu?</h1>
        <p className="lead">
          Foram <strong>{shortEuros(home.total)}</strong> em {count(home.subsidies)} apoios a {plural(home.recipients, "organização", "organizações")}, {span(home.years)}.
        </p>
        <Note
          parts={cut(
            grantors.map((grantor): Part => ({ key: grantor.nif, name: grantor.name, amount: grantor.total, href: `/da/${grantor.nif}` })),
            (many) => `Outras ${count(many)} entidades públicas`,
          )}
          direction="in"
        />
      </section>
      <section>
        <h2>Ano a ano</h2>
        <Years years={home.years} amounts={home.byYear} label="Apoios em cada lista anual" />
      </section>
    </>
  );
}

function Results({ query }: { query: string }) {
  const reading = useReading(`search ${query}`, () => search(query));
  if (reading.state !== "read") return <Waiting reading={reading} />;
  const { grantors, recipients, cut } = reading.content;
  const partial = cut && <p className="quiet">Há muitos nomes com estas palavras e só se procurou entre os que mais receberam. Junte outra palavra, como a terra, ou use o NIF.</p>;
  if (grantors.length + recipients.length === 0) {
    return (
      <section>
        <h3>Nada encontrado</h3>
        {partial}
        <p>
          Experimente menos palavras ou o NIF. Quem recebeu ou ganhou contratos como pessoa singular não aparece neste site: <Link href="/sobre">saiba porquê</Link>.
        </p>
      </section>
    );
  }
  return (
    <>
      {grantors.length > 0 && (
        <section>
          <h3>Quem dá</h3>
          <More key={query} items={grantors} step={5}>
            {(shown) => (
              <ul className="rows">
                {shown.map((grantor) => (
                  <Row
                    key={grantor.nif}
                    href={`/da/${grantor.nif}`}
                    name={grantor.name}
                    amount={grantor.total}
                    detail={grantor.guarantees ? "Garantias a empréstimos, não apoios" : plural(grantor.recipients, "organização apoiada", "organizações apoiadas")}
                  />
                ))}
              </ul>
            )}
          </More>
        </section>
      )}
      {(recipients.length > 0 || cut) && (
        <section>
          <h3>Quem recebe apoios ou ganha contratos</h3>
          {partial}
          <More key={query} items={recipients} step={30}>
            {(shown) => (
              <ul className="rows">
                {shown.map((summary) => (
                  <RecipientRow key={summary[0]} summary={summary} />
                ))}
              </ul>
            )}
          </More>
        </section>
      )}
    </>
  );
}

function NotFound({ nif }: { nif: string }) {
  return (
    <section>
      <h1>NIF {nif}</h1>
      <p>
        Este número não aparece nas listas de apoios de 2020 em diante nem ganhou contratos públicos, ou é de uma pessoa singular, que este site não mostra.{" "}
        <Link href="/">Fazer outra pesquisa</Link>.
      </p>
    </section>
  );
}

/** The way back to whoever the money was being followed from. */
function Trail() {
  const from = cameFrom();
  return (
    <p className="trail">
      <Link href={from?.href ?? "/"}>
        <span aria-hidden="true">← </span>
        {from?.title ?? "Início"}
      </Link>
    </p>
  );
}

export function RecipientPage({ nif }: { nif: string }) {
  const reading = useReading(`recipient ${nif}`, async () => {
    const [recipient, home, grantors] = await Promise.all([readRecipient(nif), readHome(), readGrantors()]);
    return { recipient, years: home.years, givers: new Set(grantors.map((grantor) => grantor.nif)) };
  });
  const recipient = reading.state === "read" ? reading.content.recipient : undefined;
  const name = recipient ? readable(recipient.name) : `NIF ${nif}`;
  useTitle(name);
  if (reading.state !== "read") return <Waiting reading={reading} />;
  if (!recipient) return <NotFound nif={nif} />;

  const { years, givers } = reading.content;
  const byYear: YearAmounts = {};
  const byGrantor = new Map<string, Part>();
  let total = 0;
  for (const { year, grantor, grantorName, amount } of recipient.rows) {
    byYear[year] = (byYear[year] ?? 0) + amount;
    total += amount;
    byGrantor.set(grantor, { key: grantor, name: grantorName, amount: (byGrantor.get(grantor)?.amount ?? 0) + amount, href: `/da/${grantor}` });
  }
  const rows = recipient.rows.toSorted((a, b) => b.year - a.year || b.amount - a.amount);
  const heading = (
    <>
      <Trail />
      <h1>{name}</h1>
      <p className="kind">
        {KIND[recipient.kind]} · NIF {nif}
      </p>
    </>
  );
  // What brought the most money comes first, under the organisation's name.
  const contractsFirst = rows.length === 0 || (recipient.contracts?.[1] ?? 0) > total;
  const support = rows.length > 0 && (
    <>
      <section className={`table table-support ${contractsFirst ? "" : "opening"}`} id="apoios" tabIndex={-1}>
        {contractsFirst ? <h2>E em apoios?</h2> : heading}
        <p className="lead">
          Recebeu <strong>{shortEuros(total)}</strong> em {plural(rows.length, "apoio público", "apoios públicos")}, {span(rows.map((row) => row.year))}. De cada 100&nbsp;€,
          vieram:
        </p>
        <Note parts={cut([...byGrantor.values()], (many) => `Outras ${count(many)} entidades públicas`)} direction="in" />
        {recipient.contracts && !contractsFirst && (
          <a className="onward" href="#contratos">
            Também ganhou {plural(recipient.contracts[0], "contrato público", "contratos públicos")} <span aria-hidden="true">↓</span>
          </a>
        )}
      </section>
      <section>
        <h2>Para quê?</h2>
        <More items={rows} step={8}>
          {(shown) => (
            <ol className="entries">
              {shown.map(({ year, grantorName, amount, decided, purpose }, index) => (
                <li key={index}>
                  <p className="entry-amount">{euros(amount)}</p>
                  <p className="entry-text">{purpose || "Sem finalidade indicada"}</p>
                  <p className="quiet">
                    {readable(grantorName)} · decisão {date(decided)} · <a href={`https://open-data.pt/pt/product/?slug=igf-public-subsidies-${year}`}>lista de {year}</a>
                  </p>
                </li>
              ))}
            </ol>
          )}
        </More>
      </section>
      <section>
        <h2>Ano a ano</h2>
        <Years years={years} amounts={byYear} label="Valor dos apoios em cada lista anual" />
      </section>
    </>
  );
  const onward = rows.length > 0 && contractsFirst && (
    <a className="onward onward-support" href="#apoios">
      Também recebeu {plural(rows.length, "apoio público", "apoios públicos")} <span aria-hidden="true">↓</span>
    </a>
  );
  return (
    <>
      {!contractsFirst && support}
      <ContractsWon nif={nif} counted={recipient.contracts} heading={contractsFirst && heading} onward={onward} givers={givers} />
      {contractsFirst && support}
      {recipient.guarantees && (
        <p className="note">
          O Fundo de Contragarantia Mútuo declarou também {plural(recipient.guarantees[0], "garantia", "garantias")} no valor de {euros(recipient.guarantees[1])}. São garantias a
          empréstimos, não dinheiro recebido, e não entram nas somas.
        </p>
      )}
      <Correction nif={nif} name={name} subsidised={rows.length > 0 || recipient.guarantees !== undefined} />
    </>
  );
}

interface ContractsWonProps {
  nif: string;
  counted: Contracts | undefined;
  /** The organisation's own heading, when its contracts open the page. */
  heading: ReactNode;
  onward: ReactNode;
  givers: Set<string>;
}

/** The contracts an organisation won, all of them asked for at once. */
function ContractsWon({ nif, counted, heading, onward, givers }: ContractsWonProps) {
  const reading = useReading(`contracts ${nif}`, () => readContracts(nif));
  const contracts = reading.state === "read" ? reading.content : [];
  if (!heading && !counted && contracts.length === 0) return null;
  return (
    <>
      <section className={`table table-contract ${heading ? "opening" : ""}`} id="contratos" tabIndex={-1}>
        {heading || <h2>E em contratos públicos?</h2>}
        {reading.state !== "read" ? <Waiting reading={reading} /> : <ContractsNote contracts={contracts} counted={counted} givers={givers} />}
        {onward}
      </section>
      {contracts.length > 0 && <ContractList contracts={contracts} />}
    </>
  );
}

const since = CONTRACT_YEARS.at(-1);

function ContractsNote({ contracts, counted, givers }: { contracts: WonContract[]; counted: Contracts | undefined; givers: Set<string> }) {
  if (contracts.length === 0) {
    return (
      <p className="lead">
        {counted
          ? `O Portal BASE conta ${plural(counted[0], "contrato ganho", "contratos ganhos")} desde 2012, no valor de ${euros(counted[1])}, nenhum de ${since} em diante.`
          : `Nenhum contrato desde ${since}.`}
      </p>
    );
  }
  const byBuyer = new Map<string, Part>();
  let total = 0;
  // The latest contract comes first, so each buyer keeps its latest name.
  for (const { buyerTaxId, buyer, price } of contracts) {
    const key = buyerTaxId ?? buyer ?? "";
    const part = byBuyer.get(key) ?? { key, name: buyer ?? "Comprador não indicado", amount: 0, href: buyerTaxId && givers.has(buyerTaxId) ? `/da/${buyerTaxId}` : undefined };
    part.amount += price ?? 0;
    total += price ?? 0;
    byBuyer.set(key, part);
  }
  const shared = contracts.filter((contract) => contract.winners > 1).length;
  return (
    <>
      <p className="lead">
        Ganhou <strong>{shortEuros(total)}</strong> em {plural(contracts.length, "contrato", "contratos")}, {span(contracts.map((contract) => contract.year))}, para prestar
        serviços, vender ou fazer obras. De cada 100&nbsp;€, vieram:
      </p>
      {total > 0 && <Note parts={cut([...byBuyer.values()], (many) => `Outros ${count(many)} compradores`)} direction="in" />}
      <p className="small">
        É o valor acordado na assinatura, não o que foi pago no fim.
        {shared > 0 && ` ${shared === 1 ? "Um contrato foi ganho" : `${count(shared)} contratos foram ganhos`} em conjunto com outros e conta aqui pelo valor inteiro.`}
      </p>
    </>
  );
}

function ContractList({ contracts }: { contracts: WonContract[] }) {
  const [year, setYear] = useState<number>();
  const years = [...new Set(contracts.map((contract) => contract.year))].toSorted((a, b) => b - a);
  const listed = year === undefined ? contracts : contracts.filter((contract) => contract.year === year);
  return (
    <section>
      <h2>Cada contrato</h2>
      {years.length > 1 && (
        <div className="tabs" role="group" aria-label="Ano dos contratos">
          {[undefined, ...years].map((candidate) => (
            <button key={candidate ?? "all"} type="button" aria-pressed={candidate === year} onClick={() => setYear(candidate)}>
              {candidate ?? "Todos"}
            </button>
          ))}
        </div>
      )}
      <More key={year} items={listed} step={8}>
        {(shown) => (
          <ol className="entries entries-contract">
            {shown.map((contract) => (
              <li key={contract.contractId}>
                <p className="entry-amount">{contract.price === null ? "Sem preço indicado" : euros(contract.price)}</p>
                <p className="entry-text">{contract.object ?? "Sem objeto indicado"}</p>
                <p className="quiet">
                  {contract.buyer === null ? "Comprador não indicado" : readable(contract.buyer)}
                  {contract.buyers > 1 && ` e mais ${contract.buyers - 1}`} · {contract.signedDate === null ? "sem data de assinatura" : `assinado a ${date(contract.signedDate)}`}
                  {contract.procedure !== null && ` · ${contract.procedure}`}
                  {contract.winners > 1 && ` · ganho em conjunto por ${count(contract.winners)}`} ·{" "}
                  <a href={`https://www.base.gov.pt/Base4/pt/detalhe/?type=contratos&id=${contract.contractId}`}>ver no Portal BASE</a>
                </p>
              </li>
            ))}
          </ol>
        )}
      </More>
    </section>
  );
}

export function GrantorPage({ nif }: { nif: string }) {
  const [kind, setKind] = useState<Kind>();
  const [filter, setFilter] = useState("");
  const reading = useReading(`grantor ${nif}`, async () => {
    const [grantors, given, home] = await Promise.all([readGrantors(), readGrantorRecipients(nif), readHome()]);
    return { grantor: grantors.find((candidate) => candidate.nif === nif), given, years: home.years };
  });
  const grantor = reading.state === "read" ? reading.content.grantor : undefined;
  useTitle(grantor ? readable(grantor.name) : `NIF ${nif}`);
  const ready = grantor !== undefined;
  useEffect(() => {
    // "Outras organizações" leads to the list, which is only there once it has been read.
    if (ready && location.hash === "#todos") document.getElementById("todos")?.scrollIntoView();
  }, [ready]);
  if (reading.state !== "read") return <Waiting reading={reading} />;
  const { given, years } = reading.content;
  if (!grantor || !given) return <NotFound nif={nif} />;

  const present = KIND_ORDER.filter((candidate) => given.counts[candidate] > 0);
  const chosen = kind ?? present[0] ?? "other";
  const asked = plain(filter).split(" ").filter(Boolean);
  const ofKind = given.recipients.filter((summary) => summary[4] === chosen);
  const listed = ofKind.filter((summary) => matches(summary[1], asked));
  const missing = years.filter((year) => grantor.byYear[year] === undefined);
  return (
    <>
      <section className="table table-support opening">
        <Trail />
        <h1>{readable(grantor.name)}</h1>
        <p className="kind">Entidade pública · NIF {nif}</p>
        <p className="lead">
          Deu <strong>{shortEuros(grantor.total)}</strong> em {grantor.guarantees ? "garantias a empréstimos" : "apoios"} a{" "}
          {plural(grantor.recipients, "organização", "organizações")}, {span(Object.keys(grantor.byYear))}. De cada 100&nbsp;€, foram para:
        </p>
        {grantor.guarantees && <p>Uma garantia não é dinheiro entregue: só é paga se o empréstimo falhar. Estes valores não entram em nenhuma soma deste site.</p>}
        <Note parts={partsOf(grantor, given)} direction="out" />
      </section>
      <section id="todos" tabIndex={-1}>
        <h2>Todos os que receberam</h2>
        <div className="tabs" role="group" aria-label="Tipo de organização">
          {present.map((candidate) => (
            <button key={candidate} type="button" aria-pressed={candidate === chosen} onClick={() => setKind(candidate)}>
              {KINDS[candidate]} <span>{count(given.counts[candidate])}</span>
            </button>
          ))}
        </div>
        <div className="filter">
          <label htmlFor="filtro">Filtrar por nome</label>
          <input id="filtro" type="search" autoComplete="off" value={filter} onChange={(event) => setFilter(event.target.value)} />
        </div>
        {ofKind.length < given.counts[chosen] && (
          <p className="quiet">
            Estão aqui as {count(ofKind.length)} que mais receberam. As outras encontram-se em <Link href="/procurar">Procurar</Link>.
          </p>
        )}
        {listed.length === 0 && <p className="quiet">Nenhuma com esse nome.</p>}
        <More key={`${chosen} ${filter}`} items={listed} step={12}>
          {(shown) => (
            <ul className="rows">
              {shown.map((summary) => (
                <RecipientRow key={summary[0]} summary={summary} guarantees={grantor.guarantees} />
              ))}
            </ul>
          )}
        </More>
      </section>
      <section>
        <h2>Ano a ano</h2>
        <Years years={years} amounts={grantor.byYear} label="Valor declarado em cada lista anual" />
        {missing.length > 0 && <p className="quiet">Sem apoios a organizações na lista de {missing.join(", ")}. Pode não ter havido, ou a entidade pode não os ter declarado.</p>}
      </section>
      <Correction nif={nif} name={readable(grantor.name)} />
    </>
  );
}

function Correction({ nif, name, subsidised = true }: { nif: string; name: string; subsidised?: boolean }) {
  return (
    <aside className="correction">
      <p>
        {subsidised
          ? "Receber um apoio público é legal e comum. Os valores são os que cada entidade declarou à Inspeção-Geral de Finanças, incluem cedências de espaços e outros benefícios avaliados em euros, e podem ter erros."
          : "Ganhar um contrato público é legal e comum. Os valores são os que o IMPIC publica a partir do Portal BASE e podem ter erros."}
      </p>
      <p>
        <a href={`${ISSUES}?title=${encodeURIComponent(`dinheiro.open-data.pt: ${name} (NIF ${nif})`)}`}>Pedir uma correção ou acrescentar uma explicação</a>
      </p>
    </aside>
  );
}

export function AboutPage() {
  useTitle("Sobre os dados");
  const home = useReading("home", readHome);
  return (
    <article className="prose">
      <h1>Sobre os dados</h1>
      <h2>De onde vêm</h2>
      <p>
        A Lei n.º 64/2013 obriga as entidades públicas a declarar os apoios que dão a privados. A Inspeção-Geral de Finanças (IGF) junta-os numa lista por ano e publica-a no
        dados.gov.pt. O open-data.pt lê essas listas e este site é feito só com o que o open-data.pt serve: a página de cada organização é pedida no momento em que a abre, e a
        pesquisa e os totais são refeitos quando o site é publicado.
      </p>
      <p>
        Os contratos vêm do Portal BASE. O IMPIC publica-os no dados.gov.pt, um ficheiro por ano. Aqui estão um a um de {CONTRACT_YEARS.at(-1)} em diante; dos anos anteriores só se
        mostra a contagem e o valor total de quem não ganhou nenhum desde então.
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
      </ul>
      <h2>O que este site não diz</h2>
      <p>Não diz que alguém fez algo errado. Um valor alto, só por si, não prova nada: pode pagar uma creche, um lar ou um quartel de bombeiros durante um ano.</p>
      <h2>A nota</h2>
      <p>
        É a proposta de desenho que o Banco Central Europeu escolheu em dezembro de 2026 para a nova nota de 100&nbsp;€. Ainda pode mudar e não está em circulação. A imagem é do{" "}
        <a href="https://www.ecb.europa.eu/euro/banknotes/future_banknotes/selected-design/html/index.en.html">Banco Central Europeu</a>, que não tem ligação a este site.
      </p>
      <h2>Listas usadas</h2>
      {home.state === "read" ? (
        <ul>
          {home.content.sources.map((source) => (
            <li key={source.product}>
              <a href={`https://open-data.pt/pt/product/?slug=${source.product}`}>{source.product}</a>, {plural(source.rows, "linha", "linhas")}, {source.attribution}
            </li>
          ))}
          {CONTRACT_YEARS.map((year) => (
            <li key={year}>
              <a href={`https://open-data.pt/pt/product/?slug=${contractList(year)}`}>{contractList(year)}</a>, IMPIC
            </li>
          ))}
        </ul>
      ) : (
        <Waiting reading={home} />
      )}
    </article>
  );
}
