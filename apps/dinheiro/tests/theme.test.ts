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

  it("goes by what is said first when a purpose names several things", () => {
    expect(themeOf("Apoio ao funcionamento do lar e transporte de alunos", "Associação X")).toBe("social");
    expect(themeOf("Bandas, Escolas de Música e Formação de Músicos", "Sociedade Filarmónica Y")).toBe("cultura");
  });

  it("does not let a passing word outweigh the name", () => {
    expect(themeOf("Cedência gratuita do edifício escolar", "RANCHO FOLCLÓRICO AS LAVADEIRAS")).toBe("cultura");
    expect(themeOf("Apoio ao investimento", "SANTA CASA DA MISERICÓRDIA DE AMARES")).toBe("social");
    expect(themeOf("Apoio para organização de eventos desportivos", "Associação Académica")).toBe("desporto");
    expect(themeOf("COVID-19 - Fundo Lisboa Protege", "CANAL DOS SENTIDOS, LDA")).toBe("economia");
  });

  it("keeps a fire brigade with the fire brigades, whatever it was paid to do", () => {
    expect(themeOf("Assistência a banhistas na época balnear e nas piscinas", "BOMBEIROS VOLUNTÁRIOS DE ANGRA")).toBe("bombeiros");
    expect(themeOf("Plano de segurança da prova desportiva Granfondo", "BOMBEIROS VOLUNTÁRIOS DE MELGAÇO")).toBe("bombeiros");
    expect(themeOf("Apoio a idosos", "ASSOCIAÇÃO HUMANITÁRIA DE SOLIDARIEDADE DE ALBUFEIRA")).toBe("social");
  });

  it("keeps fees that were not charged apart from money that was given", () => {
    expect(themeOf("Isenção de taxas do pavilhão desportivo", "Clube de Futebol Z")).toBe("taxas");
  });
});
