import { type ReactNode, useEffect, useState } from "react";
import type { RecipientSummary, YearAmounts } from "./format.ts";
import { Link } from "./router.tsx";
import { count, euros, plural, readable, shortEuros } from "./text.ts";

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
    document.title = `${title} · Dinheiro público`;
  }, [title]);
}

export function Waiting({ reading }: { reading: Reading<unknown> }) {
  return reading.state === "failed" ? (
    <p role="alert" className="note">
      Não foi possível ler os dados. Verifique a ligação e atualize a página.
    </p>
  ) : (
    <p role="status" className="quiet">
      A ler os dados…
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

export function Figures({ children }: { children: ReactNode }) {
  return <dl className="figures">{children}</dl>;
}

export function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function Row({ href, name, detail, amount }: { href: string; name: string; detail: string; amount: number }) {
  return (
    <li>
      <Link href={href} className="row">
        <span className="row-name">{readable(name)}</span>
        <span className="row-amount" title={euros(amount)}>
          {shortEuros(amount)}
        </span>
        <span className="row-detail">{detail}</span>
      </Link>
    </li>
  );
}

export function RecipientRow({ summary: [nif, name, amount, subsidies, , contracts], guarantees = false }: { summary: RecipientSummary; guarantees?: boolean | undefined }) {
  // Who was given nothing is there for its contracts: its amount is theirs, and the line says so.
  if (contracts && subsidies === 0) {
    return <Row href={`/recebe/${nif}`} name={name} amount={contracts[1]} detail={`NIF ${nif} · em ${plural(contracts[0], "contrato", "contratos")}`} />;
  }
  return (
    <Row
      href={`/recebe/${nif}`}
      name={name}
      amount={amount}
      detail={`NIF ${nif} · ${guarantees ? plural(subsidies, "garantia", "garantias") : plural(subsidies, "apoio", "apoios")}`}
    />
  );
}

/** A long list, a screenful at a time. */
export function More<Item>({ items, step, children }: { items: Item[]; step: number; children: (shown: Item[]) => ReactNode }) {
  const [shown, setShown] = useState(step);
  return (
    <>
      {children(items.slice(0, shown))}
      {items.length > shown && (
        <button type="button" className="more" onClick={() => setShown(shown + step)}>
          Mostrar mais {count(Math.min(step, items.length - shown))} de {count(items.length - shown)}
        </button>
      )}
    </>
  );
}
