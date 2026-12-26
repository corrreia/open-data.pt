import { describe, expect, it } from "vitest";
import { matches } from "../src/data.ts";
import { askedNif } from "../src/format.ts";
import { date, readable, shortEuros } from "../src/text.ts";

describe("text", () => {
  it("sets shouted names in ordinary case and leaves the others", () => {
    expect(readable("ASSOCIAÇÃO HUMANITÁRIA DE BOMBEIROS DE A-DOS-CUNHADOS")).toBe("Associação Humanitária de Bombeiros de A-Dos-Cunhados");
    expect(readable("EDP SERVIÇO UNIVERSAL, S.A.")).toBe("EDP Serviço Universal, S.A.");
    expect(readable("Edp Serviço Universal")).toBe("Edp Serviço Universal");
  });

  it("shortens amounts without changing their size", () => {
    expect([950, 402_000, 1_100_000, 22_726_819, 42_668_865_493].map(shortEuros)).toEqual(["950 €", "402 mil €", "1,1 milhão €", "22,7 milhões €", "42,67 mil milhões €"]);
    expect(date("2021-01-05")).toBe("05/01/2021");
  });

  it("knows a tax number from a name, with nine or ten digits", () => {
    expect(["501 128 930", "5016855456", "501-128-930", "50112893"].map(askedNif)).toEqual(["501128930", "5016855456", undefined, undefined]);
  });

  it("matches the start of any word, whatever the accents", () => {
    expect(matches("Associação de Bombeiros de Torres Vedras", ["bomb", "torres"])).toBe(true);
    expect(matches("Associação de Bombeiros", ["eiros"])).toBe(false);
  });
});
