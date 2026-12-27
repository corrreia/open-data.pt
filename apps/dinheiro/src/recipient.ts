import { cents, type Contracts, contractsWon, GUARANTEE_FUND, type Kind, type ProcurementEntity, type Subsidy } from "./format.ts";
import { kindOf } from "./kind.ts";

export interface GivenSubsidy {
  year: number;
  grantor: string;
  grantorName: string;
  amount: number;
  decided: string | null;
  purpose: string | null;
}

/** What one organisation received, put together when its page is opened. */
export interface Recipient {
  name: string;
  kind: Kind;
  rows: GivenSubsidy[];
  /** How many guarantees Fundo de Contragarantia Mútuo gave through it, and their value: not money received. */
  guarantees?: [count: number, amount: number];
  /** Public contracts won since 2012, as IMPIC counts them: how many and their initial value. */
  contracts?: Contracts;
}

/** Puts together what the lists of subsidies, oldest first, and IMPIC's register say of one tax number. */
export function recipientOf(lists: { year: number; rows: Subsidy[] }[], entity: ProcurementEntity | undefined): Recipient | undefined {
  // Names are typed again every year: the latest one stands.
  const named = lists
    .findLast((list) => list.rows.length > 0)
    ?.rows.at(-1)
    ?.recipient.trim();
  const contracts = entity && contractsWon(entity);
  const name = named ?? (contracts && entity.desigEntidade.trim());
  if (name === undefined) return undefined;

  const recipient: Recipient = { name, kind: kindOf(name), rows: [] };
  let guarantees = 0;
  let guaranteed = 0;
  for (const { year, rows } of lists) {
    for (const row of rows) {
      if (row.grantorTaxId === GUARANTEE_FUND) {
        guarantees += 1;
        guaranteed += row.amount;
      } else {
        recipient.rows.push({ year, grantor: row.grantorTaxId, grantorName: row.grantor, amount: row.amount, decided: row.decisionDate, purpose: row.purpose });
      }
    }
  }
  if (guarantees > 0) recipient.guarantees = [guarantees, cents(guaranteed)];
  if (contracts) recipient.contracts = contracts;
  return recipient;
}
