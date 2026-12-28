import type { ReactNode } from "react";
import { readGrantors, readSignals } from "./data.ts";
import { t } from "./messages.ts";
import { BackLink, Link } from "./router.tsx";
import type { SignalContract } from "./signals.ts";
import { council, euros, readable } from "./text.ts";
import { LostPage } from "./pages.tsx";
import { More, Outside, useReading, useTitle, Waiting } from "./ui.tsx";

/** How many cases of a signal are there at first, and how many more each time. */
const FIRST = 3;
const STEP = 10;

/** What stands out in one council's contracts: every case a sentence and a drawing, the three signals that say the most first. */
export function SignalsPage({ nif }: { nif: string }) {
  const reading = useReading(`signals ${nif}`, async () => {
    const [signals, grantors] = await Promise.all([readSignals(nif), readGrantors()]);
    return { signals, name: grantors.find((grantor) => grantor.nif === nif)?.name ?? nif };
  });
  const place = reading.state === "read" ? council(reading.content.name).place : "";
  useTitle(t.signals.title(place));
  if (reading.state !== "read") return <Waiting reading={reading} />;
  const { signals } = reading.content;
  if (!signals) return <LostPage />;

  const { names, above, next, alone, both, nearlyAll } = signals;
  const name = (winner: string): ReactNode => <span lang="pt">{readable(names[winner] ?? winner)}</span>;
  const linked = (winner: string): ReactNode => <Link href={`/recebe/${winner}`}>{name(winner)}</Link>;
  const furthest = Math.max(...above.map(timesLimit));
  const largest = Math.max(...both.organisations.flatMap(({ given, paid }) => [given[1], paid[1]]));
  return (
    <>
      <section className="table table-contract opening">
        <BackLink href={`/?camara=${nif}`}>{t.start}</BackLink>
        <h1>{t.signals.title(place)}</h1>
        <p className="lead">{t.signals.lead(signals.contracts, signals.years)}</p>
        <p>{t.signals.open}</p>
      </section>

      {above.length > 0 && (
        <Signal id="above" text={t.signals.above} cases={above}>
          {(contract) => (
            <ContractCase key={contract.id} contract={contract} said={t.signals.aboveCase(contract, name(contract.nif))}>
              <OverLimit times={timesLimit(contract)} furthest={furthest} />
            </ContractCase>
          )}
        </Signal>
      )}
      {next.companies.length > 0 && (
        <Signal id="next" text={t.signals.next} cases={next.companies} overall={t.signals.nextOverall(next.contracts, next.checked)}>
          {({ nif: winner, contracts }) => (
            <Case
              key={winner}
              said={t.signals.nextCase(contracts.length, name(winner))}
              drawing={<NearLimit times={contracts.map(timesLimit)} />}
              opened={
                <>
                  <ol className="entries">
                    {contracts.map((contract) => (
                      <li key={contract.id}>
                        <p>
                          <span className="entry-amount">{euros(contract.price)}</span>
                          {contract.limit !== undefined && ` · ${t.signals.limitOf(contract.limit)}`}
                        </p>
                        <About contract={contract} />
                        <Source contract={contract} />
                      </li>
                    ))}
                  </ol>
                  <Winner nif={winner} />
                </>
              }
            />
          )}
        </Signal>
      )}
      {alone.contracts.length > 0 && (
        <Signal id="alone" text={t.signals.alone} cases={alone.contracts} overall={t.signals.aloneOverall(alone.contracts.length, alone.tenders)}>
          {(contract) => (
            <ContractCase key={contract.id} contract={contract} said={t.signals.aloneCase(contract, name(contract.nif))}>
              <OneBidder />
            </ContractCase>
          )}
        </Signal>
      )}

      {both.organisations.length + nearlyAll.length > 0 && (
        <section className="context">
          <h2>{t.signals.context}</h2>
          <p>{t.signals.contextMeans}</p>
          {both.organisations.length > 0 && (
            <details>
              <summary className="unfold">{t.signals.both.heading(both.organisations.length)}</summary>
              <p>{t.signals.both.rule(both.years)}</p>
              <ul className="cases">
                {both.organisations.map((organisation) => (
                  <li key={organisation.nif} className="case">
                    <p className="said">{t.signals.bothCase(organisation, linked(organisation.nif))}</p>
                    <div className="pair" aria-hidden="true">
                      <span style={{ inlineSize: share(organisation.given[1], largest) }} />
                      <span style={{ inlineSize: share(organisation.paid[1], largest) }} />
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {nearlyAll.length > 0 && (
            <details>
              <summary className="unfold">{t.signals.nearlyAll.heading(nearlyAll.length)}</summary>
              <p>{t.signals.nearlyAll.rule}</p>
              <ul className="cases">
                {nearlyAll.map((company) => (
                  <li key={company.nif} className="case">
                    <p className="said">{t.signals.nearlyAllCase(company, linked(company.nif))}</p>
                    <div className="part-of" aria-hidden="true">
                      <i style={{ inlineSize: share(company.here[1], company.everywhere[1]) }} />
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
      <aside className="correction">
        <p>{t.signals.caution}</p>
        <p>
          {t.correction.ask} <a href={`mailto:contacto@open-data.pt?subject=${encodeURIComponent(t.signals.title(place))}`}>contacto@open-data.pt</a>
        </p>
      </aside>
    </>
  );
}

const share = (part: number, whole: number): string => `${(part / whole) * 100}%`;
const timesLimit = ({ price, limit = price }: SignalContract): number => price / limit;

interface SignalProps<Item> {
  id: string;
  text: { heading: (many: number) => string; rule: string; meaning: string };
  cases: Item[];
  /** How common it is among all the contracts looked at. */
  overall?: string;
  children: (item: Item) => ReactNode;
}

function Signal<Item>({ id, text, cases, overall, children }: SignalProps<Item>) {
  return (
    <section className="signal">
      <h2>{text.heading(cases.length)}</h2>
      <p>{text.rule}</p>
      <More name={id} items={cases} first={FIRST} step={STEP}>
        {(shown) => <ul className="cases">{shown.map(children)}</ul>}
      </More>
      <details>
        <summary className="unfold">{t.signals.meaning}</summary>
        <p>
          {text.meaning} {overall}
        </p>
      </details>
    </section>
  );
}

interface CaseProps {
  said: ReactNode;
  drawing: ReactNode;
  about?: ReactNode;
  opened: ReactNode;
}

/** The sentence says all that the drawing does, so the drawing is only for the eyes. */
function Case({ said, drawing, about, opened }: CaseProps) {
  return (
    <li>
      <details>
        <summary className="case">
          <span className="said">{said}</span>
          <span aria-hidden="true">{drawing}</span>
          {about}
        </summary>
        <div className="opened">{opened}</div>
      </details>
    </li>
  );
}

function ContractCase({ contract, said, children }: { contract: SignalContract; said: ReactNode; children: ReactNode }) {
  return (
    <Case
      said={said}
      drawing={children}
      about={
        <span className="quiet about" lang={contract.object === null ? undefined : "pt"}>
          {contract.object ?? t.contracts.noObject}
        </span>
      }
      opened={
        <>
          <Source contract={contract} />
          <Winner nif={contract.nif} />
        </>
      }
    />
  );
}

function About({ contract: { object } }: { contract: SignalContract }) {
  return (
    <p className="entry-text" lang={object === null ? undefined : "pt"}>
      {object ?? t.contracts.noObject}
    </p>
  );
}

function Source({ contract: { id, signed } }: { contract: SignalContract }) {
  return (
    <p>
      {t.contracts.signed(signed)} · <Outside href={`https://www.base.gov.pt/Base4/pt/detalhe/?type=contratos&id=${id}`}>{t.signals.seeContract}</Outside>
    </p>
  );
}

function Winner({ nif }: { nif: string }) {
  return (
    <p>
      <Link href={`/recebe/${nif}`}>{t.signals.seeWinner}</Link>
    </p>
  );
}

/** The amount as so many times its limit, drawn so that the limit is at the same place in every case. */
function OverLimit({ times, furthest }: { times: number; furthest: number }) {
  return (
    <span className="over">
      <span className="over-bar">
        <i style={{ inlineSize: share(1, furthest) }} />
        <i style={{ inlineSize: share(times - 1, furthest) }} />
      </span>
      <span className="over-limit" style={{ insetInlineStart: share(1, furthest) }}>
        {t.signals.limit}
      </span>
    </span>
  );
}

/** One column for each contract, as tall as its share of the limit. */
function NearLimit({ times }: { times: number[] }) {
  return (
    <span className="near">
      {times.map((share, index) => (
        <i key={index} style={{ blockSize: `${share * 100}%` }} />
      ))}
      <span>{t.signals.limit}</span>
    </span>
  );
}

/** Who bid, and the empty places beside it. */
function OneBidder() {
  return (
    <svg className="bidders" viewBox="0 0 60 24">
      {[0, 20, 40].map((left) => (
        <path key={left} d={`M${left + 5} 5.5a4 4 0 0 1 8 0a4 4 0 0 1-8 0zM${left + 2} 23v-3.5a7 7 0 0 1 14 0v3.5z`} />
      ))}
    </svg>
  );
}
