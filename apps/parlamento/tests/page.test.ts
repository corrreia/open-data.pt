import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { languageOf } from "../src/language.ts";
import worker from "../worker/index.ts";
import { pageIn } from "../worker/page.ts";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const env = { ASSETS: { fetch: async () => new Response(html) } };

describe("the page's language", () => {
  it("is English at the English address alone", () => {
    expect(languageOf("parliament.open-data.pt")).toBe("en");
    expect(languageOf("parlamento.open-data.pt")).toBe("pt");
  });

  it("is said in the page, which points to the other", () => {
    const page = pageIn(html, "en");
    expect(page).toContain('<html lang="en">');
    expect(page).toContain("<title>The 231st member</title>");
    expect(page).toContain('hreflang="pt" href="https://parlamento.open-data.pt/"');
    expect(page).not.toContain("hemiciclo");
  });
});

describe("the Worker", () => {
  it("answers each address in its language", async () => {
    const response = await worker.fetch(new Request("https://parliament.open-data.pt/"), env);
    expect(response.headers.get("content-language")).toBe("en");
    expect(await response.text()).toContain("The 231st member");
  });
  it("leads any other path to the page", async () => {
    const response = await worker.fetch(new Request("https://parlamento.open-data.pt/deputados"), env);
    expect(response.headers.get("location")).toBe("https://parlamento.open-data.pt/");
  });
});
