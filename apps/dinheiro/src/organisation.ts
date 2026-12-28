/** What open-data.pt's lists say of one organisation, gathered by the Worker so that a page asks for it once. */
import { type Contract, CONTRACT_YEARS, contractList, type Home, listYear, PROCUREMENT, type ProcurementEntity, type Subsidy } from "./format.ts";

export interface Organisation {
  /** One list a year, oldest first. */
  subsidies: { year: number; rows: Subsidy[] }[];
  /** Its line in IMPIC's register. */
  entity?: ProcurementEntity;
  /** One list a year, newest first. */
  contracts: { year: number; rows: Contract[] }[];
}

export const organisationPath = (nif: string): string => `/organisation/${nif}`;

/** The tax number a path asks about: nine digits, or the ten that a few lines have by mistake. */
export const organisationAsked = (path: string): string | undefined => /^\/organisation\/(\d{9,10})$/.exec(path)?.[1];

export type Ask = (url: string) => Promise<Response>;

/** The records of a product whose ids start with `prefix`: few, however large the product. */
async function records<Row>(ask: Ask, api: string, product: string, prefix: string): Promise<Row[]> {
  const rows: Row[] = [];
  let cursor: string | undefined;
  do {
    const query = new URLSearchParams({ idPrefix: prefix, limit: "500" });
    if (cursor) query.set("cursor", cursor);
    const response = await ask(`${api}/api/products/${product}/records?${query}`);
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`${product}: ${response.status}`);
    }
    // SAFETY: the records endpoint answers `{ data, nextCursor }`, and each caller names the product whose rows it reads.
    const page = (await response.json()) as { data: Row[]; nextCursor?: string };
    rows.push(...page.data);
    cursor = page.nextCursor;
  } while (cursor);
  return rows;
}

/** Asks every list at the same time, through the same public addresses anyone can read. */
export async function askOrganisation(nif: string, sources: Pick<Home["sources"][number], "product">[], ask: Ask, api = "https://open-data.pt"): Promise<Organisation> {
  const [subsidies, entities, contracts] = await Promise.all([
    Promise.all(
      sources.flatMap(({ product }) => {
        const year = listYear(product);
        return year === undefined ? [] : [records<Subsidy>(ask, api, product, `${nif}-`).then((rows) => ({ year, rows }))];
      }),
    ),
    records<ProcurementEntity>(ask, api, PROCUREMENT, nif),
    Promise.all(CONTRACT_YEARS.map(async (year) => ({ year, rows: await records<Contract>(ask, api, contractList(year), `${nif}-`) }))),
  ]);
  const entity = entities.find((each) => each.nifEntidade === nif);
  return entity ? { subsidies, entity, contracts } : { subsidies, contracts };
}
