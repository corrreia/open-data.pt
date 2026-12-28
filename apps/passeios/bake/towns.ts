import type { Town } from "../src/places.ts";

export interface Locality {
  name: string;
  municipality: string | null;
  municipal_seat: boolean;
  region: "Mainland" | "Madeira" | "Azores";
  longitude: number;
  latitude: number;
}

/** Which island each municipality of the Azores is on. No product says it. */
const AZORES = {
  saomiguel: ["Lagoa", "Nordeste", "Ponta Delgada", "Povoação", "Ribeira Grande", "Vila Franca do Campo"],
  santamaria: ["Vila do Porto"],
  terceira: ["Angra do Heroísmo", "Praia da Vitória"],
  graciosa: ["Santa Cruz da Graciosa"],
  saojorge: ["Calheta", "Velas"],
  pico: ["Lajes do Pico", "Madalena", "São Roque do Pico"],
  faial: ["Horta"],
  flores: ["Lajes das Flores", "Santa Cruz das Flores"],
  corvo: ["Corvo"],
};

function islandOf(region: Locality["region"], municipality: string): string {
  if (region === "Mainland") return "c";
  if (region === "Madeira") return municipality === "Porto Santo" ? "portosanto" : "madeira";
  const found = Object.entries(AZORES).find(([, names]) => names.includes(municipality));
  if (found === undefined) throw new Error(`no island for ${municipality}`);
  return found[0];
}

/** The municipalities, each at its seat. The middle of its outline can be 25 km from the town. */
export function townsOf(localities: readonly Locality[]): Omit<Town, "h">[] {
  const seats = localities.filter((row) => row.municipal_seat && row.municipality !== null),
    names = Map.groupBy(seats, (row) => row.municipality);
  if (seats.length !== 308) throw new Error(`${seats.length} municipal seats, and there are 308 municipalities`);
  return seats
    .map(({ municipality, region, longitude, latitude }) => {
      const name = municipality ?? "",
        // There is a Lagoa in the Algarve too, and a Calheta in Madeira.
        twin = region === "Azores" && (names.get(municipality)?.length ?? 0) > 1;
      return { n: twin ? `${name} (Açores)` : name, o: Number(longitude.toFixed(4)), a: Number(latitude.toFixed(4)), i: islandOf(region, name) };
    })
    .toSorted((a, b) => a.n.localeCompare(b.n, "pt"));
}
