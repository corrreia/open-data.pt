import { ORIGIN, languageOf } from "../src/language.ts";
import { pageIn } from "./page.ts";

/** Sends the page in the language of the address it is asked at. The files it is made of go out without passing here. */

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const language = languageOf(url.hostname);
    // There is one page: anything else someone types leads to it.
    if (url.pathname !== "/") return Response.redirect(new URL("/", url).href, 302);
    const page = await env.ASSETS.fetch(new Request(new URL("/", url), { method: request.method }));
    return new Response(pageIn(await page.text(), language), {
      status: page.status,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "public, max-age=0, must-revalidate",
        "content-language": language,
        link: `<${ORIGIN[language]}/>; rel="canonical"`,
      },
    });
  },
};
