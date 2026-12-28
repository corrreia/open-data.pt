import { type ReactNode, useEffect, useState } from "react";
import type { RecipientSummary, YearAmounts } from "./format.ts";
import { Link, useKept } from "./router.tsx";
import { t } from "./messages.ts";
import { euros, readable, shortEuros } from "./text.ts";

export type Reading<Content> = { state: "reading" } | { state: "failed" } | { state: "read"; content: Content };

/** What a read answers, read again when `key` changes; an answer that comes after the next question is dropped. */
export function useReading<Content>(key: string, read: () => Promise<Content>): Reading<Content> {
  const [answer, setAnswer] = useState<{ key: string; reading: Reading<Content> }>();
  useEffect(() => {
    let current = true;
    read().then(
      (content) => current && setAnswer({ key, reading: { state: "read", content } }),
      () => current && setAnswer({ key, reading: { state: "failed" } }),
    );
    return () => {
      current = false;
    };
    // `read` is made anew on every render; `key` says when it asks for something else.
  }, [key]);
  return answer?.key === key ? answer.reading : { state: "reading" };
}

export function useTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} · ${t.site}`;
  }, [title]);
}

export function Waiting({ reading }: { reading: Reading<unknown> }) {
  return reading.state === "failed" ? (
    <p role="alert" className="note">
      {t.failed}
    </p>
  ) : (
    <p role="status" className="quiet waiting">
      {t.reading}
    </p>
  );
}

/** One column per year, the amount written on each: few enough to need neither an axis nor a tooltip. */
export function Years({ years, amounts, label }: { years: number[]; amounts: YearAmounts; label: string }) {
  const largest = Math.max(...years.map((year) => amounts[year] ?? 0), 1);
  return (
    <table className="years">
      <caption>{label}</caption>
      <tbody>
        {years.map((year) => {
          const amount = amounts[year] ?? 0;
          return (
            <tr key={year}>
              <th scope="row">{year}</th>
              <td>
                <span className="bar" style={{ inlineSize: `${(amount / largest) * 100}%` }} />
              </td>
              <td className="number" title={euros(amount)}>
                {amount === 0 ? "—" : shortEuros(amount)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function Row({ href, name, detail, amount }: { href: string; name: string; detail: string; amount: number }) {
  return (
    <li>
      <Link href={href} className="row">
        <span className="row-name" lang="pt">
          {readable(name)}
        </span>
        <span className="row-amount" title={euros(amount)}>
          {shortEuros(amount)}
        </span>
        <span className="row-detail">{detail}</span>
      </Link>
    </li>
  );
}

interface RecipientRowProps {
  summary: RecipientSummary;
  guarantees?: boolean | undefined;
  /** Whether to say its tax number, which tells apart those of the same name. */
  numbered?: boolean;
}

export function RecipientRow({ summary: [nif, name, amount, subsidies, , contracts], guarantees = false, numbered = false }: RecipientRowProps) {
  // Who was given nothing is there for its contracts: its amount is theirs, and the line says so.
  const onlyContracts = contracts !== undefined && subsidies === 0;
  const what = onlyContracts ? t.inContracts(contracts[0]) : guarantees ? t.guarantees(subsidies) : t.subsidies(subsidies);
  return <Row href={`/recebe/${nif}`} name={name} amount={onlyContracts ? contracts[1] : amount} detail={numbered ? `${what} · NIF ${nif}` : what} />;
}

/** A page of another site, marked so that nobody is sent there without knowing. */
export function Outside({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href}>
      {children}&nbsp;<span aria-hidden="true">↗</span>
    </a>
  );
}

interface MoreProps<Item> {
  /** Tells it from the others of its page. */
  name: string;
  items: Item[];
  step: number;
  /** How many are there before any more are asked for. */
  first?: number;
  children: (shown: Item[]) => ReactNode;
}

/** A long list, a screenful at a time. */
export function More<Item>({ name, items, step, first = step, children }: MoreProps<Item>) {
  const [kept, setShown] = useKept(`more ${name}`, String(first));
  const shown = Number(kept);
  return (
    <>
      {children(items.slice(0, shown))}
      {items.length > shown && (
        <button type="button" className="more" onClick={() => setShown(String(shown + step))}>
          {t.more(Math.min(step, items.length - shown), items.length - shown)}
        </button>
      )}
    </>
  );
}
