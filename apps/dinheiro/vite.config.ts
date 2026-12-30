import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import type { Home } from "./src/format.ts";
import { askOrganisation, organisationAsked } from "./src/organisation.ts";

/** open-data.pt, or a kernel run with `pnpm dev` when `OPEN_DATA_API` names one. */
const API = process.env["OPEN_DATA_API"] ?? "https://open-data.pt";

/** `worker.ts` for `pnpm dev`: English at http://money.localhost:5173. */
const language: Plugin = {
  name: "language",
  configureServer(server) {
    server.middlewares.use((request, _response, next) => {
      if (request.headers.host?.startsWith("money.") && request.headers.accept?.includes("text/html")) request.url = "/en.html";
      next();
    });
    server.middlewares.use((request, response, next) => {
      const nif = organisationAsked(request.url ?? "");
      if (nif === undefined) return next();
      // SAFETY: bake.ts writes this file with this type.
      const { sources } = JSON.parse(readFileSync(new URL("public/data/home.json", import.meta.url), "utf8")) as Home;
      askOrganisation(nif, sources, (url) => fetch(url), API).then((organisation) => {
        response.setHeader("content-type", "application/json");
        response.end(JSON.stringify(organisation));
      }, next);
    });
  },
};

export default defineConfig({
  plugins: [react(), language],
  build: { outDir: "dist", emptyOutDir: true, target: "es2022", rolldownOptions: { input: ["index.html", "en.html"] } },
});
