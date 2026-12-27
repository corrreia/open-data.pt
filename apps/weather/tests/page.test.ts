import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { languageOf } from "../worker/language.ts";
import { pageIn } from "../worker/page.ts";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

describe("languageOf", () => {
  it("is English at the English address alone", () => {
    expect(languageOf("weather.open-data.pt")).toBe("en");
    expect(languageOf("tempo.open-data.pt")).toBe("pt");
  });
});

describe("pageIn", () => {
  it("says what the page is in its own language, and where it is in the other", () => {
    const page = pageIn(html, "en", "/local/evora", "Évora");
    expect(page).toContain('<html lang="en">');
    expect(page).toContain("<title>Weather in Évora</title>");
    expect(page).toContain('rel="canonical" href="https://weather.open-data.pt/local/evora"');
    expect(page).toContain('hreflang="pt" href="https://tempo.open-data.pt/local/evora"');
    expect(page).not.toContain("Tempo em");
  });

  it("does not let an address write into the page", () => {
    expect(pageIn(html, "pt", '/"><script>', undefined)).not.toContain('"><script>');
  });
});
