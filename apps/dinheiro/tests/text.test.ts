import { describe, expect, it } from "vitest";
import { matches } from "../src/data.ts";
import { askedNif } from "../src/format.ts";
import { otherHost } from "../src/language.ts";
import { readable, shortEuros, speech } from "../src/text.ts";

describe("text", () => {
  it("sets shouted names in ordinary case and leaves the others", () => {
    expect(readable("ASSOCIAÇÃO HUMANITÁRIA DE BOMBEIROS DE A-DOS-CUNHADOS")).toBe("Associação Humanitária de Bombeiros de A-Dos-Cunhados");
    expect(readable("EDP SERVIÇO UNIVERSAL, S.A.")).toBe("EDP Serviço Universal, S.A.");
    expect(readable("Edp Serviço Universal")).toBe("Edp Serviço Universal");
  });

  it("shortens amounts without changing their size", () => {
    expect([950, 402_000, 1_100_000, 22_726_819, 42_668_865_493].map(shortEuros)).toEqual(["950 €", "402 mil €", "1,1 milhão €", "22,7 milhões €", "42,67 mil milhões €"]);
    const { saidEuros } = speech("pt");
    expect([950, 402_000, 1_100_000, 42_668_865_493].map(saidEuros)).toEqual(["950 euros", "402 mil euros", "1,1 milhão de euros", "42,67 mil milhões de euros"]);
    expect(speech("pt").date("2021-01-05")).toBe("05/01/2021");
  });

  it("writes amounts and dates as each language does", () => {
    const { shortEuros, euros, date, span } = speech("en");
    expect([950, 402_300, 1_100_000, 22_726_819, 42_668_865_493].map(shortEuros)).toEqual(["€950", "€402,000", "€1.1 million", "€22.7 million", "€42.67 billion"]);
    expect([euros(1234.5), date("2021-01-05"), span([2024, 2021]), span([2024])]).toEqual(["€1,234.50", "5 Jan 2021", "from 2021 to 2024", "in 2024"]);
  });

  it("finds the site in the other language", () => {
    expect(["dinheiro.open-data.pt", "money.open-data.pt", "localhost:8787", "money.localhost:8787"].map(otherHost)).toEqual([
      "money.open-data.pt",
      "dinheiro.open-data.pt",
      "money.localhost:8787",
      "dinheiro.localhost:8787",
    ]);
  });

  it("knows a tax number from a name, with nine or ten digits", () => {
    expect(["501 128 930", "5016855456", "501-128-930", "50112893"].map(askedNif)).toEqual(["501128930", "5016855456", undefined, undefined]);
  });

  it("matches the start of any word, whatever the accents", () => {
    expect(matches("Associação de Bombeiros de Torres Vedras", ["bomb", "torres"])).toBe(true);
    expect(matches("Associação de Bombeiros", ["eiros"])).toBe(false);
  });
});
