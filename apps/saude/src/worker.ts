/** Answers each address with the page in its language, so that whoever reads it without running it gets that language too. */
import type { Language } from "./language.ts";

const HOSTS = { pt: "saude.open-data.pt", en: "health.open-data.pt" } satisfies Record<Language, string>;
/** The two pages `vite build` makes. */
const PAGES = { pt: "/", en: "/en" } satisfies Record<Language, string>;

export default {
  async fetch(request: Request, env: { ASSETS: { fetch: typeof fetch } }): Promise<Response> {
    const url = new URL(request.url);
    // There is one page. The hospital is in the fragment, which never reaches here.
    if (url.pathname !== "/") return Response.redirect(new URL("/", url).href, 302);
    const language: Language = url.hostname.startsWith("health.") ? "en" : "pt";
    const page = await env.ASSETS.fetch(new Request(new URL(PAGES[language], url), request));
    const response = new Response(page.body, page);
    response.headers.set("content-language", language);
    const link = (host: string, rel: string): string => `<https://${host}/>; rel="${rel}"`;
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
