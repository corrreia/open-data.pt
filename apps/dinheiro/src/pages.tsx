import { useDeferredValue, useState } from "react";
import { matches, readContracts, readGrantorRecipients, readGrantors, readHome, readLatestContracts, readRecipient, search } from "./data.ts";
import { askedNif, CONTRACT_YEARS, type Contracts, contractList, type Kind, plain, SHORT_PREFIX, words, type YearAmounts } from "./format.ts";
import { Link, setQuery, useQuery } from "./router.tsx";
import { count, date, euros, KIND, KINDS, plural, readable, shortEuros } from "./text.ts";
import { Figure, Figures, More, RecipientRow, Row, useReading, useTitle, Waiting, Years } from "./ui.tsx";

const ISSUES = "https://github.com/corrreia/open-data.pt/issues/new";
const KIND_ORDER: Kind[] = ["association", "company", "other"];

export function HomePage() {
  useTitle("Quem recebe e quem dá");
  const query = useQuery();
  const asked = useDeferredValue(query.trim());
  const home = useReading("home", readHome);
  const searching = words(asked).length > 0 || askedNif(asked) !== undefined;
  return (
    <>
      <section className="hero">
        <h1>Quem recebe dinheiro público?</h1>
        <p>Procure uma associação, uma empresa ou uma câmara. Veja quanto recebeu, de quem, quando e para quê.</p>
        <search>
          <label htmlFor="pesquisa">Nome ou NIF</label>
          <input
            id="pesquisa"
            type="search"
            autoComplete="off"
            enterKeyHint="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="bombeiros torres vedras"
          />
        </search>
      </section>
      {searching ? (
        <Results query={asked} />
      ) : (
        <>
          {asked !== "" && <p className="quiet">Escreva pelo menos {SHORT_PREFIX} letras de uma palavra.</p>}
          {home.state === "read" ? (
            <section>
              <h2>O que está aqui</h2>
              <Figures>
                <Figure label="Apoios a organizações" value={count(home.content.subsidies)} />
                <Figure label="Organizações que receberam" value={count(home.content.recipients)} />
                <Figure label="Valor total" value={shortEuros(home.content.total)} />
              </Figures>
              <Years years={home.content.years} amounts={home.content.byYear} label="Apoios por ano da lista" />
            </section>
          ) : (
            <Waiting reading={home} />
          )}
          <Municipalities />
        </>
      )}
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
        <h2>Nada encontrado</h2>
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
          <h2>Quem dá</h2>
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
          <h2>Quem recebe apoios ou ganha contratos</h2>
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

function Municipalities() {
  const [filter, setFilter] = useState("");
  const reading = useReading("grantors", readGrantors);
  if (reading.state !== "read") return null;
  const asked = plain(filter).split(" ").filter(Boolean);
  const municipalities = reading.content.filter((grantor) => grantor.municipality && matches(grantor.name, asked)).toSorted((a, b) => b.associations - a.associations);
  return (
    <section>
      <h2>As câmaras e as associações</h2>
      <p>Quanto cada câmara declarou ter dado a associações, fundações e misericórdias, em dinheiro ou em cedências.</p>
      <div className="filter">
        <label htmlFor="camara">Encontrar uma câmara</label>
        <input id="camara" type="search" autoComplete="off" value={filter} onChange={(event) => setFilter(event.target.value)} />
      </div>
      {municipalities.length === 0 && <p className="quiet">Nenhuma câmara com esse nome.</p>}
      <More key={filter} items={municipalities} step={12}>
        {(shown) => (
          <ul className="rows">
            {shown.map((grantor) => (
              <Row
                key={grantor.nif}
                href={`/da/${grantor.nif}`}
                name={grantor.name}
                amount={grantor.associations}
                detail={`${plural(Object.keys(grantor.byYear).length, "ano", "anos")} de listas`}
              />
            ))}
          </ul>
        )}
      </More>
    </section>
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

export function RecipientPage({ nif }: { nif: string }) {
  const reading = useReading(`recipient ${nif}`, async () => {
    const [recipient, home] = await Promise.all([readRecipient(nif), readHome()]);
    return { recipient, years: home.years };
  });
  const recipient = reading.state === "read" ? reading.content.recipient : undefined;
  const name = recipient ? readable(recipient.name) : `NIF ${nif}`;
  useTitle(name);
  if (reading.state !== "read") return <Waiting reading={reading} />;
  if (!recipient) return <NotFound nif={nif} />;

  const { years } = reading.content;
  const byYear: YearAmounts = {};
  const byGrantor = new Map<string, { name: string; amount: number; subsidies: number }>();
  let total = 0;
  for (const { year, grantor, grantorName, amount } of recipient.rows) {
    byYear[year] = (byYear[year] ?? 0) + amount;
    total += amount;
    const given = byGrantor.get(grantor) ?? { amount: 0, subsidies: 0 };
    byGrantor.set(grantor, { name: grantorName, amount: given.amount + amount, subsidies: given.subsidies + 1 });
  }
  const rows = recipient.rows.toSorted((a, b) => b.year - a.year || b.amount - a.amount);
  return (
    <>
      <header className="entity">
        <p className="quiet">
          {KIND[recipient.kind]} · NIF {nif}
        </p>
        <h1>{name}</h1>
        {rows.length > 0 && (
          <p className="total">
            {euros(total)} <span>em {plural(rows.length, "apoio público", "apoios públicos")}</span>
          </p>
        )}
      </header>
      {recipient.guarantees && (
        <p className="note">
          O Fundo de Contragarantia Mútuo declarou também {plural(recipient.guarantees[0], "garantia", "garantias")} no valor de {euros(recipient.guarantees[1])}. São garantias a
          empréstimos, não dinheiro recebido, e não entram nas somas.
        </p>
      )}
      {rows.length > 0 && (
        <>
          <section>
            <h2>Ano a ano</h2>
            <Years years={years} amounts={byYear} label="Valor dos apoios em cada lista anual" />
          </section>
          <section>
            <h2>Quem deu</h2>
            <ul className="rows">
              {[...byGrantor]
                .toSorted((a, b) => b[1].amount - a[1].amount)
                .map(([grantor, given]) => (
                  <Row key={grantor} href={`/da/${grantor}`} name={given.name} amount={given.amount} detail={plural(given.subsidies, "apoio", "apoios")} />
                ))}
            </ul>
          </section>
        </>
      )}
      <ContractsWon key={nif} nif={nif} counted={recipient.contracts} />
      {rows.length > 0 && (
        <section>
          <h2>Cada apoio</h2>
          <More items={rows} step={40}>
            {(shown) => (
              <ol className="subsidies">
                {shown.map(({ year, grantorName, amount, decided, purpose }, index) => (
                  <li key={index}>
                    <p className="subsidy-amount">{euros(amount)}</p>
                    <p className="subsidy-purpose">{purpose || "Sem finalidade indicada"}</p>
                    <p className="quiet">
                      {readable(grantorName)} · decisão {date(decided)} · <a href={`https://open-data.pt/pt/product/?slug=igf-public-subsidies-${year}`}>lista de {year}</a>
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </More>
        </section>
      )}
      <Correction nif={nif} name={name} subsidised={rows.length > 0 || recipient.guarantees !== undefined} />
    </>
  );
}

function ContractsWon({ nif, counted }: { nif: string; counted: Contracts | undefined }) {
  const [chosen, setChosen] = useState<number>();
  const latest = useReading(`latest contracts ${nif}`, () => readLatestContracts(nif));
  const year = chosen ?? (latest.state === "read" ? latest.content?.year : undefined);
  if (!counted && year === undefined) return null;
  return (
    <section>
      <h2>Contratos públicos</h2>
      {counted && (
        <p>
          O Portal BASE conta {plural(counted[0], "contrato público ganho", "contratos públicos ganhos")} por este NIF desde 2012, com o valor inicial de {euros(counted[1])}.
        </p>
      )}
      <p>Um contrato paga um serviço, uma compra ou uma obra: não é um apoio e não entra na soma dos apoios.</p>
      {latest.state !== "read" ? (
        <Waiting reading={latest} />
      ) : year === undefined ? (
        <p className="quiet">Nenhum de {CONTRACT_YEARS.at(-1)} em diante. Os anos anteriores ainda não estão aqui um a um.</p>
      ) : (
        <>
          <div className="tabs" role="group" aria-label="Ano dos contratos">
            {CONTRACT_YEARS.map((candidate) => (
              <button key={candidate} type="button" aria-pressed={candidate === year} onClick={() => setChosen(candidate)}>
                {candidate}
              </button>
            ))}
          </div>
          <ContractsOfYear nif={nif} year={year} />
        </>
      )}
    </section>
  );
}

function ContractsOfYear({ nif, year }: { nif: string; year: number }) {
  const reading = useReading(`contracts ${nif} ${year}`, () => readContracts(nif, year));
  if (reading.state !== "read") return <Waiting reading={reading} />;
  const contracts = reading.content;
  if (contracts.length === 0) return <p className="quiet">Nenhum contrato na lista de {year}.</p>;
  const shared = contracts.filter((contract) => contract.winners > 1).length;
  return (
    <>
      <p className="contracts-total">
        <strong>{euros(contracts.reduce((sum, contract) => sum + (contract.price ?? 0), 0))}</strong> em {plural(contracts.length, "contrato", "contratos")} na lista de {year}.
        {shared > 0 && ` ${shared === 1 ? "Um foi ganho" : `${count(shared)} foram ganhos`} em conjunto com outros e conta aqui pelo valor inteiro.`}
      </p>
      <More key={year} items={contracts} step={20}>
        {(shown) => (
          <ol className="subsidies">
            {shown.map((contract) => (
              <li key={contract.contractId}>
                <p className="subsidy-amount">{contract.price === null ? "Sem preço indicado" : euros(contract.price)}</p>
                <p className="subsidy-purpose contract-object">{contract.object ?? "Sem objeto indicado"}</p>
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
      <p className="quiet">
        O valor é o acordado na assinatura, não o que foi pago no fim. Fonte: <a href={`https://open-data.pt/pt/product/?slug=${contractList(year)}`}>lista de {year}</a>, IMPIC.
      </p>
    </>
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
      <header className="entity">
        <p className="quiet">Quem dá · NIF {nif}</p>
        <h1>{readable(grantor.name)}</h1>
        <p className="total">
          {euros(grantor.total)}{" "}
          <span>
            {grantor.guarantees ? "em garantias" : "em apoios"} a {plural(grantor.recipients, "organização", "organizações")}
          </span>
        </p>
      </header>
      {grantor.guarantees && <p className="note">Este fundo declara garantias dadas a empréstimos, não dinheiro entregue. Os valores não entram em nenhuma soma deste site.</p>}
      <section>
        <h2>Ano a ano</h2>
        <Years years={years} amounts={grantor.byYear} label="Valor declarado em cada lista anual" />
        {missing.length > 0 && <p className="quiet">Sem apoios a organizações na lista de {missing.join(", ")}. Pode não ter havido, ou a entidade pode não os ter declarado.</p>}
      </section>
      <section>
        <h2>Quem recebeu</h2>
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
            Estão aqui as {count(ofKind.length)} que mais receberam. As outras encontram-se na <Link href="/">pesquisa</Link>.
          </p>
        )}
        {listed.length === 0 && <p className="quiet">Nenhuma com esse nome.</p>}
        <More key={`${chosen} ${filter}`} items={listed} step={30}>
          {(shown) => (
            <ul className="rows">
              {shown.map((summary) => (
                <RecipientRow key={summary[0]} summary={summary} guarantees={grantor.guarantees} />
              ))}
            </ul>
          )}
        </More>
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
        mostra a contagem e o valor total de cada organização.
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
