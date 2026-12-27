import type { ReactNode } from "react";
import { readGrantors, readSignals } from "./data.ts";
import { t } from "./messages.ts";
import { BackLink, Link } from "./router.tsx";
import type { SignalContract } from "./signals.ts";
import { council, euros, readable } from "./text.ts";
import { LostPage } from "./pages.tsx";
import { More, Outside, useReading, useTitle, Waiting } from "./ui.tsx";

/** What stands out in one council's contracts: each question with its first case told in a sentence, and the rest below it. */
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
  const name = (winner: string): ReactNode => (
    <Link href={`/recebe/${winner}`} lang="pt">
      {readable(names[winner] ?? winner)}
    </Link>
  );
  const [firstAbove] = above;
  const [firstNext] = next.companies;
  const [firstAlone] = alone.contracts;
  const [firstBoth] = both.organisations;
  const [firstNearlyAll] = nearlyAll;
  return (
    <>
      <section className="table table-contract opening">
        <BackLink href={`/?camara=${nif}`}>{t.start}</BackLink>
        <h1>{t.signals.title(place)}</h1>
        <p className="lead">{t.signals.lead(signals.contracts, signals.years)}</p>
      </section>

      {firstAbove && (
        <Signal text={t.signals.above} first={t.signals.aboveCase(firstAbove, name(firstAbove.nif))} source={firstAbove}>
          <Contracts id="above" contracts={above} name={name} detail={(contract) => t.signals.limit(contract.limit ?? 0)} />
        </Signal>
      )}
      {firstNext && (
        <Signal text={t.signals.next} first={t.signals.nextCase(firstNext.contracts.length, name(firstNext.nif))} note={t.signals.nextOverall(next.contracts, next.checked)}>
          {next.companies.map(({ nif: winner, contracts }) => (
            <div key={winner} className="company">
              <h3>{name(winner)}</h3>
              <Contracts id={`next ${winner}`} contracts={contracts} detail={(contract) => t.signals.limit(contract.limit ?? 0)} />
            </div>
          ))}
        </Signal>
      )}
      {firstAlone && (
        <Signal
          text={t.signals.alone}
          first={t.signals.aloneCase(firstAlone, name(firstAlone.nif))}
          source={firstAlone}
          note={t.signals.aloneOverall(alone.contracts.length, alone.tenders)}
        >
          <Contracts id="alone" contracts={alone.contracts} name={name} detail={(contract) => (contract.full ? t.signals.full : undefined)} />
        </Signal>
      )}
      {firstBoth && (
        <Signal text={t.signals.both} first={t.signals.bothCase(firstBoth, name(firstBoth.nif), both.years)}>
          <ul className="entries entries-contract">
            {both.organisations.map((organisation) => (
              <li key={organisation.nif}>
                <p className="entry-text">{name(organisation.nif)}</p>
                <p className="quiet">{t.signals.bothDetail(organisation)}</p>
              </li>
            ))}
          </ul>
        </Signal>
      )}
      {firstNearlyAll && (
        <Signal text={t.signals.nearlyAll} first={t.signals.nearlyAllCase(firstNearlyAll, name(firstNearlyAll.nif), signals.years)}>
          <ul className="entries entries-contract">
            {nearlyAll.map((company) => (
              <li key={company.nif}>
                <p className="entry-text">{name(company.nif)}</p>
                <p className="quiet">{t.signals.nearlyAllDetail(company)}</p>
              </li>
            ))}
          </ul>
        </Signal>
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

interface SignalProps {
  text: { heading: string; why: string; normal: string; all: string };
  first: ReactNode;
  /** The contract the first case is about, when it is about one. */
  source?: SignalContract;
  note?: ReactNode;
  children: ReactNode;
}

function Signal({ text, first, source, note, children }: SignalProps) {
  return (
    <section className="signal">
      <h2>{text.heading}</h2>
      <p className="case">{first}</p>
      {source && (
        <p>
          {source.object && (
            <>
              <span lang="pt">“{source.object}”</span>{" "}
            </>
          )}
          <Outside href={contractPage(source.id)}>{t.signals.seeContract}</Outside>
        </p>
      )}
      <dl>
        <dt>{t.signals.why}</dt>
        <dd>
          {text.why} {note}
        </dd>
        <dt>{t.signals.normal}</dt>
        <dd>{text.normal}</dd>
      </dl>
      <details>
        <summary>{text.all}</summary>
        {children}
      </details>
    </section>
  );
}

const contractPage = (id: string): string => `https://www.base.gov.pt/Base4/pt/detalhe/?type=contratos&id=${id}`;

interface ContractsProps {
  id: string;
  contracts: SignalContract[];
  name?: (nif: string) => ReactNode;
  detail: (contract: SignalContract) => string | undefined;
}

function Contracts({ id, contracts, name, detail }: ContractsProps) {
  return (
    <More name={id} items={contracts} step={10}>
      {(shown) => (
        <ol className="entries entries-contract">
          {shown.map((contract) => {
            const said = detail(contract);
            return (
              <li key={contract.id}>
                <p className="entry-amount">{euros(contract.price)}</p>
                <p className="entry-text" lang={contract.object === null ? undefined : "pt"}>
                  {contract.object ?? t.contracts.noObject}
                </p>
                <p className="quiet">
                  {name && <>{name(contract.nif)} · </>}
                  {t.contracts.signed(contract.signed)}
                  {said && ` · ${said}`} · <Outside href={contractPage(contract.id)}>{t.contracts.source}</Outside>
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </More>
  );
}
