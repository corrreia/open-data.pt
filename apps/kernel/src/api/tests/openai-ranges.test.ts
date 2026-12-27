import { describe, expect, it, vi } from "vitest";

import { openAiRanges } from "#/api/openai-ranges";

const HOUR = 3600_000;

describe("OpenAI's address ranges", () => {
  it("reads the published list once and again only when it is old", async () => {
    let clock = 0;
    let reads = 0;
    const ranges = openAiRanges(
      async () => {
        reads += 1;
        return Response.json({ creationTime: "2026-12-20", prefixes: [{ ipv4Prefix: `100.31.168.${reads}/32` }, { ipv6Prefix: "2001:db8::/48" }, { other: 1 }] });
      },
      () => clock,
    );
    expect(await ranges.current()).toEqual(["100.31.168.1/32", "2001:db8::/48"]);
    clock = 5 * HOUR;
    expect(await ranges.current()).toEqual(["100.31.168.1/32", "2001:db8::/48"]);
    expect(reads).toBe(1);
    clock = 7 * HOUR;
    expect(await ranges.current()).toEqual(["100.31.168.2/32", "2001:db8::/48"]);
  });

  it("reads once when several callers find the list old together", async () => {
    let reads = 0;
    const ranges = openAiRanges(
      async () => {
        reads += 1;
        return Response.json({ prefixes: [{ ipv4Prefix: "100.31.168.162/32" }] });
      },
      () => 0,
    );
    expect(await Promise.all([ranges.current(), ranges.current(), ranges.current()])).toEqual([["100.31.168.162/32"], [], []]);
    expect(await ranges.current()).toEqual(["100.31.168.162/32"]);
    expect(reads).toBe(1);
  });

  it("keeps the last list when OpenAI fails, and waits before asking again", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    let clock = 0;
    let reads = 0;
    const answers = [
      () => new Response("down", { status: 503 }),
      () => Response.json({ prefixes: [{ ipv4Prefix: "100.31.168.162/32" }] }),
      () => new Response("<html>moved</html>"),
      () => Response.json({ prefixes: [] }),
    ];
    const ranges = openAiRanges(
      async () => answers[reads++]?.() ?? Response.error(),
      () => clock,
    );
    expect(await ranges.current()).toEqual([]);
    expect(await ranges.current()).toEqual([]);
    expect(reads).toBe(1);
    for (const hour of [1, 8, 9]) {
      clock = hour * HOUR;
      expect(await ranges.current()).toEqual(["100.31.168.162/32"]);
    }
    expect(reads).toBe(4);
    expect(logged).toHaveBeenCalledTimes(3);
    logged.mockRestore();
  });
});
