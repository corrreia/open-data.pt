/**
 * Answers each address with the page in its language, so that whoever reads it without running it gets that language too,
 * and gathers what the lists say of one organisation, so that its page asks for it once.
 */
import type { Home } from "./format.ts";
import type { Language } from "./language.ts";
import { askOrganisation, organisationAsked } from "./organisation.ts";

const HOSTS = { pt: "dinheiro.open-data.pt", en: "money.open-data.pt" } satisfies Record<Language, string>;
/** The two pages `vite build` makes. */
const PAGES = { pt: "/", en: "/en" } satisfies Record<Language, string>;

/** The lists change once a week at most. */
const KEPT = "public, max-age=3600";

interface Fetcher {
  fetch(request: Request): Promise<Response>;
}
interface Env {
  ASSETS: Fetcher;
}
interface Context {
  /** The Worker's own entrypoints, called through their cache. */
  exports: { Organisations: Fetcher };
}

const unavailable = (): Response => Response.json({ error: "open-data.pt did not answer" }, { status: 503, headers: { "cache-control": "no-store" } });

/** The only cached entrypoint (wrangler.jsonc): it runs when nobody asked about this organisation in the last hour. */
export const Organisations = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const nif = organisationAsked(new URL(request.url).pathname);
    if (nif === undefined) return new Response(null, { status: 404 });
    try {
      const home = await env.ASSETS.fetch(new Request(new URL("/data/home.json", request.url)));
      // SAFETY: bake.ts writes this file with this type.
      const { sources } = (await home.json()) as Home;
      return Response.json(await askOrganisation(nif, sources, (url) => fetch(url)), { headers: { "cache-control": KEPT } });
    } catch (error) {
      console.error(JSON.stringify({ event: "organisation_failed", nif, error: error instanceof Error ? error.message : String(error) }));
      return unavailable();
    }
  },
};

export default {
  async fetch(request: Request, env: Env, context: Context): Promise<Response> {
    const url = new URL(request.url);
    const nif = organisationAsked(url.pathname);
    // One address for both languages, so that they share what is kept.
    if (nif !== undefined) return context.exports.Organisations.fetch(new Request(`https://${HOSTS.pt}${url.pathname}`));
    const language: Language = url.hostname.startsWith("money.") ? "en" : "pt";
    const page = await env.ASSETS.fetch(new Request(new URL(PAGES[language], url), request));
    const response = new Response(page.body, page);
    response.headers.set("content-language", language);
    // Every page exists at both addresses, under the same path.
    const link = (host: string, rel: string): string => `<https://${host}${url.pathname}>; rel="${rel}"`;
    response.headers.set(
      "link",
      [
        link(HOSTS[language], "canonical"),
        `${link(HOSTS.pt, "alternate")}; hreflang="pt"`,
        `${link(HOSTS.en, "alternate")}; hreflang="en"`,
        `${link(HOSTS.pt, "alternate")}; hreflang="x-default"`,
      ].join(", "),
    );
    return response;
  },
};
