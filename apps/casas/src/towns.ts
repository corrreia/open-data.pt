import type { Town } from "./data.ts";

/** A name as it goes in an address: "Póvoa de Varzim" is povoa-de-varzim. */
export const slugOf = (name: string): string =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");

/** Each town's address by its code. There are two called Lagoa, and theirs also say the district. */
export function slugsOf(towns: Pick<Town, "code" | "name" | "district">[]): Map<string, string> {
  const count = new Map<string, number>();
  for (const { name } of towns) count.set(name, (count.get(name) ?? 0) + 1);
  return new Map(towns.map(({ code, name, district }) => [code, (count.get(name) ?? 0) > 1 ? `${slugOf(name)}-${slugOf(district)}` : slugOf(name)]));
}
