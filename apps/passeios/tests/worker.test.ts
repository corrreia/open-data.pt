import { describe, expect, it } from "vitest";
import worker from "../src/worker.ts";

/** Static files that say which one was asked for. */
const ASSETS = { fetch: async (request: Request | URL | string) => new Response(new URL(request instanceof Request ? request.url : request).pathname) };

const ask = (url: string): Promise<Response> => worker.fetch(new Request(url), { ASSETS });

describe("worker", () => {
  it("answers each address in its language", async () => {
    const [portuguese, english] = await Promise.all([ask("https://passeios.open-data.pt/"), ask("https://trips.open-data.pt/")]);
    expect([await portuguese.text(), portuguese.headers.get("content-language")]).toEqual(["/", "pt"]);
    expect([await english.text(), english.headers.get("content-language")]).toEqual(["/en", "en"]);
    expect(english.headers.get("link")).toContain('<https://passeios.open-data.pt/>; rel="alternate"; hreflang="pt"');
  });
});
