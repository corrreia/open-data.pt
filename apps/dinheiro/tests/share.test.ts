import { describe, expect, it } from "vitest";
import { cut, layout, outOfHundred, type Part } from "../src/share.ts";
import { council, span } from "../src/text.ts";

const part = (key: string, amount: number): Part => ({ key, name: key, amount });

describe("a 100-euro note", () => {
  it("gives whole euros that add up to 100", () => {
    expect(outOfHundred([1, 1, 1])).toEqual([34, 33, 33]);
    expect(outOfHundred([995, 3, 2])).toEqual([100, 0, 0]);
    expect(outOfHundred([5])).toEqual([100]);
    expect(outOfHundred([])).toEqual([]);
  });

  it("names the five largest and joins the others, unless only one is left", () => {
    const amounts = [1, 7, 2, 6, 3, 5, 4];
    const pieces = cut(
      amounts.map((amount) => part(String(amount), amount)),
      (count) => `Outras ${count}`,
      "/todas",
    );
    expect(pieces.map((piece) => piece.name)).toEqual(["7", "6", "5", "4", "3", "Outras 2"]);
    expect(pieces.at(-1)).toMatchObject({ amount: 3, href: "/todas" });
    expect(
      cut(
        amounts.slice(1).map((amount) => part(String(amount), amount)),
        () => "Outras",
      ),
    ).toHaveLength(6);
    expect(cut([part("devolvido", -5), part("a", 1)], () => "")).toHaveLength(1);
  });

  it("cuts pieces as tall as their share and gives every row room to be read", () => {
    const { pieces, height } = layout([90, 9, 1], 400);
    expect(pieces.map((piece) => piece.height)).toEqual([360, 36, 4]);
    expect(Math.min(...pieces.map((piece) => piece.rowHeight))).toBeGreaterThan(70);
    expect(pieces.reduce((sum, piece) => sum + piece.rowHeight, 0)).toBe(height);
    const last = pieces[2];
    expect(last && last.top + last.height).toBeLessThanOrEqual(height);
  });
});

describe("how things are said", () => {
  it("says a council's place and the years covered", () => {
    expect(council("MUNICÍPIO DO PORTO")).toEqual({ of: "do", place: "Porto" });
    expect(council("Câmara Municipal de Torres Vedras")).toEqual({ of: "de", place: "Torres Vedras" });
    expect([span([2024, 2021, 2024]), span(["2024"])]).toEqual(["de 2021 a 2024", "em 2024"]);
  });
});
