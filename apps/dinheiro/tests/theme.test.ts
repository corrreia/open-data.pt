import { describe, expect, it } from "vitest";
import { themeOf } from "../src/theme.ts";

describe("themeOf", () => {
  it("goes by the purpose first and by the name when that says nothing", () => {
    expect(themeOf("Manutenção de relvados sintéticos", "Associação X")).toBe("desporto");
    expect(themeOf("Apoio à atividade regular", "ASSOCIAÇÃO HUMANITÁRIA DE BOMBEIROS DE LISBOA")).toBe("bombeiros");
    expect(themeOf(null, "Agrupamento de Escolas Y")).toBe("escolas");
    expect(themeOf("Cobertura de prejuízos", "SOCIEDADE DE TRANSPORTES COLETIVOS DO PORTO SA")).toBe("servicos");
    expect(themeOf("Cedência do autocarro para deslocação", "União Futebol")).toBe("desporto");
    expect(themeOf("Subsídio", "Associação X")).toBe("outros");
  });

  it("keeps fees that were not charged apart from money that was given", () => {
    expect(themeOf("Isenção de taxas do pavilhão desportivo", "Clube de Futebol Z")).toBe("taxas");
  });
});
