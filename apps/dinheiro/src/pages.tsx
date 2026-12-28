import { Fragment, type ReactNode, useDeferredValue, useEffect, useRef, useState } from "react";
import { matches, readContracts, readCouncilThemes, readGrantorRecipients, readGrantors, readHome, readRecipient, readSignals, search, type WonContract } from "./data.ts";
import {
  askedNif,
  CONTRACT_YEARS,
  type Contracts,
  contractList,
  type Grantor,
  type GrantorRecipients,
  type Kind,
  plain,
  type RecipientSummary,
  SHORT_PREFIX,
  words,
  type YearAmounts,
} from "./format.ts";
import { kindOf } from "./kind.ts";
import { t } from "./messages.ts";
import { Note } from "./note.tsx";
import { BackLink, cameFrom, Link, setInAddress, useInAddress, useKept } from "./router.tsx";
import { cut, type Part } from "./share.ts";
import { SIGNAL_COUNCILS } from "./signals.ts";
import { council, count, euros, readable } from "./text.ts";
import { type Theme, THEMES } from "./theme.ts";
import { More, Outside, RecipientRow, Row, useReading, useTitle, Waiting, Years } from "./ui.tsx";

const CONTACT = "contacto@open-data.pt";
const KIND_ORDER: Kind[] = ["association", "company", "other"];
/** Torres Vedras, until another is chosen. */
const FIRST_COUNCIL = "502173653";
const FIRST_COUNCIL_NAME = "Município de Torres Vedras";
const COUNCIL_KEY = "camara";

const themePath = (nif: string, theme: string, year: number): string => `/camara/${nif}/${theme}?ano=${year}`;
const byThemePath = (nif: string, year?: number): string => `/?camara=${nif}${year === undefined ? "" : `&ano=${year}`}`;

export function HomePage() {
  useTitle(t.home.title);
  const asked = useInAddress("camara");
  const nif = asked || (localStorage.getItem(COUNCIL_KEY) ?? FIRST_COUNCIL);
  const reading = useReading("grantors", readGrantors);
  const councils = reading.state === "read" ? reading.content.filter((grantor) => grantor.municipality) : [];
  const chosen = councils.find((grantor) => grantor.nif === nif) ?? councils.find((grantor) => grantor.nif === FIRST_COUNCIL);
  useEffect(() => {
    // The other language is another site, with a memory of its own: the address carries the council there.
    if (asked === "" && nif !== FIRST_COUNCIL) setInAddress("camara", nif);
    if (asked !== "" && localStorage.getItem(COUNCIL_KEY) === null) localStorage.setItem(COUNCIL_KEY, asked);
  }, [asked, nif]);
  const picker = (
    <CouncilPicker
      councils={councils}
      chosen={chosen}
      onChoose={(council) => {
        localStorage.setItem(COUNCIL_KEY, council);
        setInAddress("camara", council);
      }}
    />
  );
  return (
    <>
      <section className="table table-support opening">
        <h1>{t.home.question(picker, chosen?.name ?? FIRST_COUNCIL_NAME)}</h1>
        {chosen ? <ThemesNote key={chosen.nif} grantor={chosen} /> : <Waiting reading={reading} />}
      </section>
      {chosen && SIGNAL_COUNCILS.includes(chosen.nif) && <SignalsInvite key={`signals ${chosen.nif}`} grantor={chosen} />}
      <SearchSection />
      <section>
        <h2>{t.home.twoColours}</h2>
        <dl className="meanings">
          <div className="meaning meaning-support">
            <dt>{t.home.support}</dt>
            <dd>{t.home.supportMeans}</dd>
          </div>
          <div className="meaning meaning-contract">
            <dt>{t.home.contract}</dt>
            <dd>{t.home.contractMeans}</dd>
          </div>
        </dl>
        <p>{t.home.bothLegal}</p>
      </section>
    </>
  );
}

/** The years there are to choose from, and the one the address asks for or else the latest. */
function useYear(years: number[]): number | undefined {
  const asked = Number(useInAddress("ano"));
  return years.includes(asked) ? asked : years.at(-1);
}

function YearTabs({ years, chosen }: { years: number[]; chosen: number }) {
  return (
    <div className="tabs years-tabs" role="group" aria-label={t.home.year}>
      {years.toReversed().map((year) => (
        <button key={year} type="button" aria-pressed={year === chosen} onClick={() => setInAddress("ano", String(year))}>
          {year}
        </button>
      ))}
    </div>
  );
}

const sum = (amounts: number[]): number => amounts.reduce((total, amount) => total + amount, 0);
/** The two that say the least come last, whatever their size. */
const LAST: Theme[] = ["taxas", "outros"];

/** The note of one council in one year, shared out by what the money was for. */
function ThemesNote({ grantor: { nif } }: { grantor: Grantor }) {
  const reading = useReading(`themes ${nif}`, () => readCouncilThemes(nif));
  const years = reading.state === "read" && reading.content ? Object.keys(reading.content.years).map(Number) : [];
  const year = useYear(years);
  if (reading.state !== "read") return <Waiting reading={reading} />;
  const given = reading.content?.years[year ?? 0];
  if (!given || year === undefined) return null;
  const parts = THEMES.map((theme): Part & { key: Theme } => ({
    key: theme,
    name: t.themes[theme].name,
    amount: sum((given[theme] ?? []).map(([, amount]) => amount)),
    href: themePath(nif, theme, year),
    own: true,
    waived: theme === "taxas",
  }))
    .filter((part) => part.amount > 0)
    .toSorted((a, b) => LAST.indexOf(a.key) - LAST.indexOf(b.key) || b.amount - a.amount);
  const recipients = new Set(Object.values(given).flatMap((entries) => entries.map(([recipient]) => recipient)));
  return (
    <>
      <YearTabs years={years} chosen={year} />
      <p className="lead">{t.home.gave(sum(parts.map((part) => part.amount)), year, recipients.size)}</p>
      <Note key={year} parts={parts} direction="out" />
      <p className="small">
        {parts.some((part) => part.waived) && `${t.home.waived} `}
        {t.home.deduced}
      </p>
      <p className="small">
        <Link href={`/da/${nif}`}>{t.home.everyone}</Link>
      </p>
    </>
  );
}

/** The way to what stands out in a council's contracts, once there is something to show. */
function SignalsInvite({ grantor: { nif, name } }: { grantor: Grantor }) {
  const reading = useReading(`signals ${nif}`, () => readSignals(nif));
  if (reading.state !== "read" || !reading.content) return null;
  const { above, alone } = reading.content;
  return (
    <section className="table table-contract opening invite">
      <h2>{t.signals.invite.heading}</h2>
      <p>{t.signals.invite.found(above.length, alone.contracts.length)}</p>
      <Link href={`/invulgar/${nif}`} className="press">
        {t.signals.invite.go(council(name).place)} <span aria-hidden="true">→</span>
      </Link>
    </section>
  );
}

/** Who a council gave to under one theme. */
export function ThemePage({ nif, theme }: { nif: string; theme: Theme }) {
  const { name, about } = t.themes[theme];
  const reading = useReading(`theme ${nif}`, async () => {
    const [grantors, themes] = await Promise.all([readGrantors(), readCouncilThemes(nif)]);
    return { grantor: grantors.find((grantor) => grantor.nif === nif), themes };
  });
  const content = reading.state === "read" ? reading.content : undefined;
  const years = Object.keys(content?.themes?.years ?? {}).map(Number);
  const year = useYear(years);
  useTitle(content?.grantor ? `${name}, ${council(content.grantor.name).place}` : name);
  if (reading.state !== "read") return <Waiting reading={reading} />;
  const { grantor, themes } = reading.content;
  if (!grantor || !themes || year === undefined) return <NotFound nif={nif} />;
  const given = themes.years[year]?.[theme] ?? [];
  const summaries = given.map(([recipient, amount, subsidies]): RecipientSummary => {
    const recipientName = themes.names[recipient] ?? recipient;
    return [recipient, recipientName, amount, subsidies, kindOf(recipientName)];
  });
  const parts = cut(
    summaries.map(([recipient, recipientName, amount]): Part => ({ key: recipient, name: recipientName, amount, href: `/recebe/${recipient}` })),
    t.others.organisations,
    "#todos",
  );
  return (
    <>
      <section className="table table-support opening">
        <BackLink href={byThemePath(nif, year)}>{t.theme.council(grantor.name, year)}</BackLink>
        <h1>{name}</h1>
        <p className="kind">{about}</p>
        <YearTabs years={years} chosen={year} />
        {given.length === 0 ? (
          <p className="lead">{t.theme.nothing(year)}</p>
        ) : (
          <p className="lead">
            {t.theme.gave(sum(given.map(([, amount]) => amount)), given.length)} {parts.length > 1 && t.theme.outOf}
          </p>
        )}
        {parts.length > 1 && <Note key={year} parts={parts} direction="out" />}
      </section>
      {given.length > 0 && (
        <section id="todos" tabIndex={-1}>
          <h2>{t.theme.everyone}</h2>
          <p>{t.theme.follow}</p>
          <More key={year} name={String(year)} items={summaries} step={12}>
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
      <Correction nif={nif} name={readable(grantor.name)} />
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
  const { place } = council(chosen?.name ?? FIRST_COUNCIL_NAME);
  const choose = (nif: string): void => {
    onChoose(nif);
    dialog.current?.close();
  };
  return (
    <>
      <button type="button" className="place" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        {place}
        <svg viewBox="0 0 12 8" aria-hidden="true">
          <path d="M1 1.5 6 6.5 11 1.5" />
        </svg>
        <span className="hidden">{t.picker.another}</span>
      </button>
      <dialog ref={dialog} aria-label={t.picker.label} onClose={() => setFilter("")} onClick={(event) => event.target === dialog.current && dialog.current.close()}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (listed[0]) choose(listed[0].nif);
          }}
        >
          <label htmlFor="camara">{t.picker.which}</label>
          <input id="camara" type="search" autoComplete="off" autoFocus value={filter} onChange={(event) => setFilter(event.target.value)} />
          <button type="button" className="close" onClick={() => dialog.current?.close()}>
            {t.picker.close}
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
        {listed.length === 0 && <p>{t.picker.none}</p>}
      </dialog>
    </>
  );
}

/** The largest recipients, and the rest of what was given as one part: the file lists the largest of each kind only. */
function partsOf(grantor: Grantor, given: GrantorRecipients): Part[] {
  const parts = given.recipients.map(([nif, name, amount]): Part => ({ key: nif, name, amount, href: `/recebe/${nif}` }));
  const pieces = cut(parts, () => t.others.organisations(grantor.recipients - 5), `/da/${grantor.nif}#todos`);
  const last = pieces.at(-1);
  if (last?.key === "others") last.amount = grantor.total - pieces.slice(0, -1).reduce((sum, part) => sum + part.amount, 0);
  return pieces;
}

function SearchSection({ page = false }: { page?: boolean }) {
  const query = useInAddress("q");
  const asked = useDeferredValue(query.trim());
  const searching = words(asked).length > 0 || askedNif(asked) !== undefined;
  const Heading = page ? "h1" : "h2";
  return (
    <section className="finder">
      <Heading>{t.search.heading}</Heading>
      <search>
        <label htmlFor="pesquisa">{t.search.label}</label>
        <input
          id="pesquisa"
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          autoFocus={page}
          value={query}
          onChange={(event) => setInAddress("q", event.target.value)}
          placeholder="bombeiros torres vedras"
        />
      </search>
      {searching ? <Results query={asked} /> : asked !== "" && <p className="quiet">{t.search.tooShort(SHORT_PREFIX)}</p>}
    </section>
  );
}

export function SearchPage() {
  useTitle(t.search.title);
  return <SearchSection page />;
}

export function CountryPage() {
  useTitle(t.country.title);
  const reading = useReading("country", async () => {
    const [grantors, home] = await Promise.all([readGrantors(), readHome()]);
    return { grantors: grantors.filter((grantor) => !grantor.guarantees), home };
  });
  if (reading.state !== "read") return <Waiting reading={reading} />;
  const { grantors, home } = reading.content;
  return (
    <>
      <section className="table table-support opening">
        <h1>{t.country.question}</h1>
        <p className="lead">{t.country.total(home.total, home.subsidies, home.recipients, home.years)}</p>
        <Note
          parts={cut(
            grantors.map((grantor): Part => ({ key: grantor.nif, name: grantor.name, amount: grantor.total, href: `/da/${grantor.nif}` })),
            t.others.publicBodies,
          )}
          direction="in"
        />
      </section>
      <section>
        <h2>{t.yearByYear}</h2>
        <Years years={home.years} amounts={home.byYear} label={t.country.years} />
      </section>
    </>
  );
}

function Results({ query }: { query: string }) {
  const reading = useReading(`search ${query}`, () => search(query));
  if (reading.state !== "read") return <Waiting reading={reading} />;
  const { grantors, recipients, cut } = reading.content;
  const partial = cut && <p className="quiet">{t.search.partial}</p>;
  if (grantors.length + recipients.length === 0) {
    return (
      <section>
        <h3>{t.search.nothing}</h3>
        {partial}
        <p>{t.search.nothingHelp}</p>
      </section>
    );
  }
  return (
    <>
      {grantors.length > 0 && (
        <section>
          <h3>{t.search.givers}</h3>
          <More key={query} name={`givers ${query}`} items={grantors} step={5}>
            {(shown) => (
              <ul className="rows">
                {shown.map((grantor) => (
                  <Row
                    key={grantor.nif}
                    href={`/da/${grantor.nif}`}
                    name={grantor.name}
                    amount={grantor.total}
                    detail={grantor.guarantees ? t.search.onlyGuarantees : t.search.supported(grantor.recipients)}
                  />
                ))}
              </ul>
            )}
          </More>
        </section>
      )}
      {(recipients.length > 0 || cut) && (
        <section>
          <h3>{t.search.receivers}</h3>
          {partial}
          <More key={query} name={`receivers ${query}`} items={recipients} step={30}>
            {(shown) => (
              <ul className="rows">
                {shown.map((summary) => (
                  <RecipientRow key={summary[0]} summary={summary} numbered />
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
      <p className="lead">{t.notFound}</p>
    </section>
  );
}

/** An address that leads nowhere says so, instead of showing the home page as if it had been asked for. */
export function LostPage() {
  useTitle(t.lost.title);
  return (
    <section>
      <h1>{t.lost.title}</h1>
      <p className="lead">{t.lost.help}</p>
    </section>
  );
}

/** The way back to whoever the money was being followed from. */
function Trail() {
  const from = cameFrom();
  return <BackLink href={from?.href ?? "/"}>{from?.title ?? t.start}</BackLink>;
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
        {t.kind[recipient.kind]} · NIF {nif}
      </p>
    </>
  );
  // What brought the most money comes first, under the organisation's name.
  const contractsFirst = rows.length === 0 || (recipient.contracts?.[1] ?? 0) > total;
  const support = rows.length > 0 && (
    <>
      <section className={`table table-support ${contractsFirst ? "" : "opening"}`} id="apoios" tabIndex={-1}>
        {contractsFirst ? <h2>{t.recipient.andSupport}</h2> : heading}
        <p className="lead">
          {t.recipient.received(
            total,
            rows.length,
            rows.map((row) => row.year),
          )}
        </p>
        <Note parts={cut([...byGrantor.values()], t.others.publicBodies)} direction="in" />
        {recipient.contracts && !contractsFirst && (
          <a className="onward" href="#contratos">
            {t.recipient.alsoContracts(recipient.contracts[0])} <span aria-hidden="true">↓</span>
          </a>
        )}
      </section>
      <section>
        <h2>{t.recipient.whatFor}</h2>
        <More name="grants" items={rows} step={8}>
          {(shown) => (
            <ol className="entries">
              {shown.map(({ year, grantorName, amount, decided, purpose }, index) => (
                <li key={index}>
                  <p className="entry-amount">{euros(amount)}</p>
                  <p className="entry-text" lang={purpose ? "pt" : undefined}>
                    {purpose || t.recipient.noPurpose}
                  </p>
                  <p className="quiet">
                    <span lang="pt">{readable(grantorName)}</span> · {t.recipient.decided(decided)} · {t.recipient.listOf(year)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </More>
        <p className="quiet after">
          {t.recipient.source}{" "}
          {[...new Set(rows.map((row) => row.year))].map((year, index) => (
            <Fragment key={year}>
              {index > 0 && ", "}
              <Outside href={t.productPage(`igf-public-subsidies-${year}`)}>{year}</Outside>
            </Fragment>
          ))}
        </p>
      </section>
      <section>
        <h2>{t.yearByYear}</h2>
        <Years years={years} amounts={byYear} label={t.recipient.years} />
      </section>
    </>
  );
  const onward = rows.length > 0 && contractsFirst && (
    <a className="onward onward-support" href="#apoios">
      {t.recipient.alsoSupport(rows.length)} <span aria-hidden="true">↓</span>
    </a>
  );
  return (
    <>
      {!contractsFirst && support}
      <ContractsWon nif={nif} counted={recipient.contracts} heading={contractsFirst && heading} onward={onward} givers={givers} />
      {contractsFirst && support}
      {recipient.guarantees && <p className="note">{t.recipient.guaranteed(...recipient.guarantees)}</p>}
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
        {heading || <h2>{t.contracts.and}</h2>}
        {reading.state !== "read" ? <Waiting reading={reading} /> : <ContractsNote contracts={contracts} counted={counted} givers={givers} />}
        {onward}
      </section>
      {contracts.length > 0 && <ContractList contracts={contracts} />}
    </>
  );
}

const since = CONTRACT_YEARS.at(-1) ?? 0;

function ContractsNote({ contracts, counted, givers }: { contracts: WonContract[]; counted: Contracts | undefined; givers: Set<string> }) {
  if (contracts.length === 0) {
    return <p className="lead">{counted ? t.contracts.noneSince(counted, since) : t.contracts.none(since)}</p>;
  }
  const byBuyer = new Map<string, Part>();
  let total = 0;
  // The latest contract comes first, so each buyer keeps its latest name.
  for (const { buyerTaxId, buyer, price } of contracts) {
    const key = buyerTaxId ?? buyer ?? "";
    const part = byBuyer.get(key) ?? {
      key,
      name: buyer ?? t.contracts.noBuyer,
      own: buyer === null,
      amount: 0,
      href: buyerTaxId && givers.has(buyerTaxId) ? `/da/${buyerTaxId}` : undefined,
    };
    part.amount += price ?? 0;
    total += price ?? 0;
    byBuyer.set(key, part);
  }
  const shared = contracts.filter((contract) => contract.winners > 1).length;
  return (
    <>
      <p className="lead">
        {t.contracts.won(
          total,
          contracts.length,
          contracts.map((contract) => contract.year),
        )}
      </p>
      {total > 0 && <Note parts={cut([...byBuyer.values()], t.others.buyers)} direction="in" />}
      <p className="small">
        {t.contracts.agreed}
        {shared > 0 && ` ${t.contracts.shared(shared)}`}
      </p>
    </>
  );
}

function ContractList({ contracts }: { contracts: WonContract[] }) {
  const [chosen, setChosen] = useKept("contracts", "all");
  const year = chosen === "all" ? undefined : Number(chosen);
  const years = [...new Set(contracts.map((contract) => contract.year))].toSorted((a, b) => b - a);
  const listed = year === undefined ? contracts : contracts.filter((contract) => contract.year === year);
  return (
    <section>
      <h2>{t.contracts.each}</h2>
      {years.length > 1 && (
        <div className="tabs" role="group" aria-label={t.contracts.yearOf}>
          {[undefined, ...years].map((candidate) => (
            <button key={candidate ?? "all"} type="button" aria-pressed={candidate === year} onClick={() => setChosen(String(candidate ?? "all"))}>
              {candidate ?? t.contracts.all}
            </button>
          ))}
        </div>
      )}
      <More key={year} name={`contracts ${chosen}`} items={listed} step={8}>
        {(shown) => (
          <ol className="entries entries-contract">
            {shown.map((contract) => (
              <li key={contract.contractId}>
                <p className="entry-amount">{contract.price === null ? t.contracts.noPrice : euros(contract.price)}</p>
                <p className="entry-text" lang={contract.object === null ? undefined : "pt"}>
                  {contract.object ?? t.contracts.noObject}
                </p>
                <p className="quiet">
                  {contract.buyer === null ? t.contracts.noBuyer : <span lang="pt">{readable(contract.buyer)}</span>}
                  {contract.buyers > 1 && t.contracts.moreBuyers(contract.buyers - 1)} · {t.contracts.signed(contract.signedDate)}
                  {contract.procedure !== null && (
                    <>
                      {" · "}
                      <span lang="pt">{contract.procedure}</span>
                    </>
                  )}
                  {contract.winners > 1 && ` · ${t.contracts.wonBy(contract.winners)}`} ·{" "}
                  <Outside href={`https://www.base.gov.pt/Base4/pt/detalhe/?type=contratos&id=${contract.contractId}`}>{t.contracts.source}</Outside>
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
  const [kind, setKind] = useKept("kind", "");
  const [filter, setFilter] = useKept("filter", "");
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
  const chosen = present.find((candidate) => candidate === kind) ?? present[0] ?? "other";
  const asked = plain(filter).split(" ").filter(Boolean);
  const ofKind = given.recipients.filter((summary) => summary[4] === chosen);
  const listed = ofKind.filter((summary) => matches(summary[1], asked));
  const missing = years.filter((year) => grantor.byYear[year] === undefined);
  return (
    <>
      <section className="table table-support opening">
        <Trail />
        <h1>{readable(grantor.name)}</h1>
        <p className="kind">
          {t.grantor.kind} · NIF {nif}
        </p>
        <p className="lead">{t.grantor.gave(grantor.total, grantor.guarantees === true, grantor.recipients, Object.keys(grantor.byYear))}</p>
        {grantor.guarantees && <p>{t.grantor.guarantee}</p>}
        <Note parts={partsOf(grantor, given)} direction="out" />
        {grantor.municipality && (
          <p className="small">
            <Link href={byThemePath(nif)}>{t.grantor.byTheme}</Link>
          </p>
        )}
      </section>
      <section id="todos" tabIndex={-1}>
        <h2>{t.grantor.everyone}</h2>
        <div className="tabs" role="group" aria-label={t.grantor.kindOf}>
          {present.map((candidate) => (
            <button key={candidate} type="button" aria-pressed={candidate === chosen} onClick={() => setKind(candidate)}>
              {t.kinds[candidate]} <span>{count(given.counts[candidate])}</span>
            </button>
          ))}
        </div>
        <div className="filter">
          <label htmlFor="filtro">{t.grantor.filter}</label>
          <input id="filtro" type="search" autoComplete="off" value={filter} onChange={(event) => setFilter(event.target.value)} />
        </div>
        {ofKind.length < given.counts[chosen] && <p className="quiet">{t.grantor.largest(ofKind.length)}</p>}
        {listed.length === 0 && <p className="quiet">{t.grantor.none}</p>}
        <More key={`${chosen} ${filter}`} name={`${chosen} ${filter}`} items={listed} step={12}>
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
        <h2>{t.yearByYear}</h2>
        <Years years={years} amounts={grantor.byYear} label={t.grantor.years} />
        {missing.length > 0 && <p className="quiet after">{t.grantor.missing(missing)}</p>}
      </section>
      <Correction nif={nif} name={readable(grantor.name)} />
    </>
  );
}

function Correction({ nif, name, subsidised = true }: { nif: string; name: string; subsidised?: boolean }) {
  return (
    <aside className="correction">
      <p>{subsidised ? t.correction.subsidies : t.correction.contracts}</p>
      <p>
        {t.correction.ask} <a href={`mailto:${CONTACT}?subject=${encodeURIComponent(`dinheiro.open-data.pt: ${name} (NIF ${nif})`)}`}>{CONTACT}</a>
      </p>
    </aside>
  );
}

export function AboutPage() {
  useTitle(t.about.title);
  const home = useReading("home", readHome);
  return (
    <article className="prose">
      <h1>{t.about.title}</h1>
      {t.about.body(since)}
      {home.state === "read" ? (
        <ul>
          {home.content.sources.map((source) => (
            <li key={source.product}>
              <Outside href={t.productPage(source.product)}>{source.product}</Outside>, {t.about.rows(source.rows)}, <span lang="pt">{source.attribution}</span>
            </li>
          ))}
          {CONTRACT_YEARS.map((year) => (
            <li key={year}>
              <Outside href={t.productPage(contractList(year))}>{contractList(year)}</Outside>, IMPIC
            </li>
          ))}
        </ul>
      ) : (
        <Waiting reading={home} />
      )}
    </article>
  );
}
