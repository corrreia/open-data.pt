/**
 * What the site needs of one list, without its rows: who gave how much to whom. `bake.ts` publishes one for each list with
 * the site, and the next build takes it from there instead of reading the list again, for as long as the list is the same.
 */
import { isCouncil, contractsWon, type Contracts, type ProcurementEntity, type Subsidy } from "./format.ts";
import { type Theme, themeOf } from "./theme.ts";

/** One year's list. Organisations are in the order they first appear, under the last name the list gives them. */
export interface SubsidyDigest {
  recipients: [nif: string, name: string][];
  grantors: {
    nif: string;
    name: string;
    given: [recipient: string, amount: number, subsidies: number][];
    /** What a council gave, by what it was for. */
    themes?: [theme: Theme, recipient: string, amount: number, subsidies: number][];
  }[];
}

/** The organisations that won contracts. */
export type RegisterDigest = [nif: string, name: string, contracts: Contracts][];

type Themes = Map<string, [theme: Theme, recipient: string, amount: number, subsidies: number]>;

export function digestSubsidies(rows: Iterable<Subsidy>): SubsidyDigest {
  const recipients = new Map<string, string>();
  const grantors = new Map<string, { name: string; given: Map<string, [amount: number, subsidies: number]>; themes: Themes }>();
  for (const row of rows) {
    recipients.set(row.recipientTaxId, row.recipient.trim());
    let grantor = grantors.get(row.grantorTaxId);
    if (!grantor) {
      grantor = { name: "", given: new Map(), themes: new Map() };
      grantors.set(row.grantorTaxId, grantor);
    }
    grantor.name = row.grantor.trim();
    const [amount, subsidies] = grantor.given.get(row.recipientTaxId) ?? [0, 0];
    grantor.given.set(row.recipientTaxId, [amount + row.amount, subsidies + 1]);
    if (isCouncil(row.grantor)) {
      const theme = themeOf(row.purpose, row.recipient);
      const key = `${theme} ${row.recipientTaxId}`;
      const tally = grantor.themes.get(key) ?? [theme, row.recipientTaxId, 0, 0];
      tally[2] += row.amount;
      tally[3] += 1;
      grantor.themes.set(key, tally);
    }
  }
  return {
    recipients: [...recipients],
    grantors: [...grantors].map(([nif, { name, given, themes }]) => ({
      nif,
      name,
      given: [...given].map(([recipient, tally]) => [recipient, ...tally]),
      ...(themes.size > 0 && { themes: [...themes.values()] }),
    })),
  };
}

/** IMPIC's register names people too: only organisations are kept, since the digest is published. */
export function digestRegister(entities: Iterable<ProcurementEntity>): RegisterDigest {
  const digest: RegisterDigest = [];
  for (const entity of entities) {
    const contracts = contractsWon(entity);
    if (contracts) digest.push([entity.nifEntidade, entity.desigEntidade.trim(), contracts]);
  }
  return digest;
}
