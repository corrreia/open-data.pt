import { describe, expect, it } from "vitest";
import { otherHost } from "../src/language.ts";
import worker from "../src/worker.ts";

/** Static files that say which one was asked for. */
const ASSETS = { fetch: async (request: Request | URL | string) => new Response(new URL(request instanceof Request ? request.url : request).pathname) };

const ask = (url: string): Promise<Response> => worker.fetch(new Request(url), { ASSETS });

describe("worker", () => {
  it("answers each address in its language", async () => {
    const [portuguese, english] = await Promise.all([ask("https://saude.open-data.pt/"), ask("https://health.open-data.pt/")]);
    expect([await portuguese.text(), portuguese.headers.get("content-language")]).toEqual(["/", "pt"]);
    expect([await english.text(), english.headers.get("content-language")]).toEqual(["/en", "en"]);
  });

  it("says where the page is in the other language", async () => {
    const link = (await ask("https://health.open-data.pt/")).headers.get("link");
    expect(link).toContain('<https://health.open-data.pt/>; rel="canonical"');
    expect(link).toContain('<https://saude.open-data.pt/>; rel="alternate"; hreflang="pt"');
  });

  it("sends any other path to the page", async () => {
    const answer = await ask("https://saude.open-data.pt/hospital");
    expect([answer.status, answer.headers.get("location")]).toEqual([302, "https://saude.open-data.pt/"]);
  });
});

describe("otherHost", () => {
  it("finds the other language's address, live or local", () => {
    expect(["saude.open-data.pt", "health.open-data.pt", "localhost:5173", "health.localhost:5173"].map(otherHost)).toEqual([
      "health.open-data.pt",
      "saude.open-data.pt",
      "health.localhost:5173",
      "saude.localhost:5173",
    ]);
  });
});
