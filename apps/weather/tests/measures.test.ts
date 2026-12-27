import { describe, expect, it } from "vitest";
import { shortName } from "../src/measures.ts";

describe("shortName", () => {
  it("keeps the town, whichever side of it IPMA writes the rest", () => {
    expect(
      ["Lisboa (Geofísico)", "Porto, Massarelos", "Madeira, Porto Moniz", "São Miguel / Lagoa das Furnas (DROTRH)", "Ponta do Sol/Lugar de Baixo", "Évora"].map(shortName),
    ).toEqual(["Lisboa", "Porto", "Porto Moniz", "Lagoa das Furnas", "Ponta do Sol", "Évora"]);
  });
});
