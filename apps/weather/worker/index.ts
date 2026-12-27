import places from "../src/places.json" with { type: "json" };
import { languageOf, nameIn, SITE } from "./language.ts";
import { pageIn } from "./page.ts";

/**
 * Sends the pages in the language of the address they are asked at. Everything else the site is
 * made of is a file that goes out without passing here.
 */

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

/** The same page under a name someone might type, each kept to one address. */
const ALIASES = new Map([
  ["/creditors", "/credits/"],
  ["/creditos", "/credits/"],
  ["/avisos", "/mapa/avisos"],
  ["/sismos", "/subsolo"],
]);

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const language = languageOf(url.hostname);
    const path = url.pathname.length > 1 ? url.pathname.replace(/\/$/u, "") : "/";
    const alias = ALIASES.get(path);
    if (alias !== undefined) return Response.redirect(new URL(alias, url).href, 301);
    const file = async (name: string): Promise<Response> => env.ASSETS.fetch(new Request(new URL(name, url), { method: request.method }));

    if (path === "/manifest.webmanifest") {
      const manifest = await (await file("/manifest.webmanifest")).text();
      const { title, short, description } = SITE[language];
      // SAFETY: the manifest is this site's own file, a JSON object.
      const written = JSON.parse(manifest) as object;
      return Response.json({ ...written, name: title, short_name: short, description, lang: language }, { headers: { "content-type": "application/manifest+json" } });
    }
    if (path === "/credits") return language === "en" ? file("/credits/en/") : file("/credits/");

    const page = await file("/");
    const [first, slug] = path.split("/").filter((part) => part !== "");
    const place = first === "local" ? places.find((each) => each.slug === slug) : undefined;
    return new Response(pageIn(await page.text(), language, path, place && nameIn(language, place)), {
      status: page.status,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=0, must-revalidate", "content-language": language },
    });
  },
};
