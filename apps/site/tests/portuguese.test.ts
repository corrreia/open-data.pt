import { SITE_PAGES as PAGES } from "@open-data-pt/api";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const ORIGIN = "https://open-data.pt";

/** The site reads its language from the tab's address as it loads, so these load it at a Portuguese one. */
describe("the site at a Portuguese address", () => {
  let locale: typeof import("../src/lib/locale");
  let navigation: typeof import("../src/lib/navigation");
  let operations: typeof import("../src/components/ops/runs");

  beforeAll(async () => {
    vi.stubGlobal("location", new URL(`${ORIGIN}/pt/catalog/`));
    vi.resetModules();
    locale = await import("../src/lib/locale");
    navigation = await import("../src/lib/navigation");
    operations = await import("../src/components/ops/runs");
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("links to the site's pages in Portuguese, and leaves what has one language alone", () => {
    expect(locale.LOCALE).toBe("pt");
    expect(locale.localHref("/")).toBe("/pt/");
    expect(locale.localHref("/product/?slug=x#map")).toBe("/pt/product/?slug=x#map");
    for (const href of ["/docs", "/api/products", "/llms.txt", "https://example.com/catalog/"]) expect(locale.localHref(href), href).toBe(href);
    expect(locale.otherLanguageHref({ pathname: "/pt/catalog/", search: "?topic=energy", hash: "" })).toBe("/catalog/?topic=energy");
  });

  it("opens Portuguese pages in place, and loads the site anew for an English one", () => {
    for (const { path } of PAGES) {
      expect(navigation.sitePageOf(new URL(`/pt${path}`, ORIGIN), ORIGIN), path).toBe(path);
      expect(navigation.sitePageOf(new URL(path, ORIGIN), ORIGIN), path).toBeUndefined();
      expect(navigation.pageOf(`/pt${path}`), path).toBe(path);
    }
    expect(navigation.sitePageOf(new URL("/pt/product?slug=x", ORIGIN), ORIGIN)).toBe("/product/");
  });

  it("titles each page in Portuguese as it opens in place", () => {
    for (const page of PAGES) expect(navigation.SITE_PAGES.get(page.path)?.title, page.path).toBe(page.pt.title);
  });

  it("keeps the agent's links in Portuguese, whichever language the conversation began in", () => {
    expect(navigation.siteHref("/product/?slug=x")).toBe("/pt/product/?slug=x");
    expect(navigation.siteHref("/pt/product/?slug=x")).toBe("/pt/product/?slug=x");
    expect(navigation.siteHref("https://open-data.pt/product/?slug=x")).toBe("/pt/product/?slug=x");
    expect(navigation.siteHref("/docs")).toBe("/docs");
  });

  it("names a run's trigger, and shows one it has no word for as it is", () => {
    expect(operations.triggerLabel("scheduled")).toBe("agendada");
    expect(operations.triggerLabel("repair")).toBe("repair");
    expect(operations.isScheduled("repair")).toBe(false);
  });
});
