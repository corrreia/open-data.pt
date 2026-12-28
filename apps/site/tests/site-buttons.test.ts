import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** The strip's buttons are set in the typefaces of the sites they open, and index.html asks for only some letters of those. */
describe("the strip of sites", () => {
  it("loads every letter the names of the sites take, in both languages", () => {
    const names = [...readFileSync("apps/site/src/text/shell.ts", "utf8").matchAll(/name: "([^"]+)", host:/g)].map((match) => match[1]);
    const letters = decodeURIComponent(readFileSync("apps/site/index.html", "utf8").match(/&text=([^"]+)"/)?.[1] ?? "");
    expect(names).toHaveLength(12);
    expect([...names.join("")].filter((letter) => !letters.includes(letter))).toEqual([]);
  });
});
