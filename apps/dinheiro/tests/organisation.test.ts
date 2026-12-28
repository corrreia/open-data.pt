import { describe, expect, it } from "vitest";
import { askOrganisation, organisationAsked } from "../src/organisation.ts";

const SOURCES = [{ product: "igf-public-subsidies-2024" }, { product: "igf-public-subsidies-2025" }, { product: "base-procurement-entities" }];

/** An API that has one grant, one register line and two pages of contracts for 2026. */
function api(asked: string[]) {
  return async (address: string): Promise<Response> => {
    const url = new URL(address);
    asked.push(url.pathname + url.search);
    const product = url.pathname.split("/")[3];
    if (product === "igf-public-subsidies-2025") return Response.json({ data: [{ amount: 5 }] });
    if (product === "base-procurement-entities") return Response.json({ data: [{ nifEntidade: "5012013640" }, { nifEntidade: "501201364" }] });
    if (product === "base-contracts-2026")
      return Response.json(url.searchParams.has("cursor") ? { data: [{ contractId: "b" }] } : { data: [{ contractId: "a" }], nextCursor: "next" });
    return Response.json({ data: [] });
  };
}

describe("askOrganisation", () => {
  it("gathers every list of one organisation, page after page", async () => {
    const asked: string[] = [];
    const organisation = await askOrganisation("501201364", SOURCES, api(asked));
    expect(organisation.subsidies).toEqual([
      { year: 2024, rows: [] },
      { year: 2025, rows: [{ amount: 5 }] },
    ]);
    expect(organisation.entity).toEqual({ nifEntidade: "501201364" });
    expect(organisation.contracts[0]).toEqual({ year: 2026, rows: [{ contractId: "a" }, { contractId: "b" }] });
    expect(asked).toContain("/api/products/base-contracts-2015/records?idPrefix=501201364-&limit=500");
    // Two years of grants, the register, twelve years of contracts and a second page.
    expect(asked).toHaveLength(16);
  });

  it("fails when any list does, so that half an answer is never kept", async () => {
    await expect(askOrganisation("501201364", SOURCES, async () => new Response(null, { status: 429 }))).rejects.toThrow("429");
  });
});

describe("organisationAsked", () => {
  it("takes tax numbers alone", () => {
    expect(organisationAsked("/organisation/501201364")).toBe("501201364");
    expect(organisationAsked("/organisation/501201364/x")).toBeUndefined();
    expect(organisationAsked("/organisation/abc")).toBeUndefined();
    expect(organisationAsked("/recebe/501201364")).toBeUndefined();
  });
});
