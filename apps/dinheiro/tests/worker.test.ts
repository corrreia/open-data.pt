import { describe, expect, it } from "vitest";
import worker from "../src/worker.ts";

/** Static files that say which one was asked for. */
const ASSETS = { fetch: async (request: Request) => new Response(new URL(request.url).pathname) };
/** The cached entrypoint, saying which address it was given. */
const Organisations = { fetch: async (request: Request) => new Response(request.url) };

const ask = (url: string): Promise<Response> => worker.fetch(new Request(url), { ASSETS }, { exports: { Organisations } });

describe("worker", () => {
  it("answers each address in its language, whatever the path", async () => {
    const [portuguese, english] = await Promise.all([ask("https://dinheiro.open-data.pt/sobre"), ask("https://money.open-data.pt/sobre")]);
    expect([await portuguese.text(), portuguese.headers.get("content-language")]).toEqual(["/", "pt"]);
    expect([await english.text(), english.headers.get("content-language")]).toEqual(["/en", "en"]);
  });

  it("says where the same page is in the other language", async () => {
    const link = (await ask("https://money.open-data.pt/camara/502173653/desporto?ano=2024")).headers.get("link");
    expect(link).toContain('<https://money.open-data.pt/camara/502173653/desporto>; rel="canonical"');
    expect(link).toContain('<https://dinheiro.open-data.pt/camara/502173653/desporto>; rel="alternate"; hreflang="pt"');
  });

  it("asks for an organisation at one address, whichever the language and the query", async () => {
    const answers = await Promise.all(["https://dinheiro.open-data.pt/organisation/501201364", "https://money.open-data.pt/organisation/501201364?x=1"].map(ask));
    expect(await Promise.all(answers.map((answer) => answer.text()))).toEqual(Array(2).fill("https://dinheiro.open-data.pt/organisation/501201364"));
  });
});
