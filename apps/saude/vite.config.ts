import { defineConfig, type Plugin } from "vite";

/** `worker.ts` for `pnpm dev`: English at http://health.localhost:5173. */
const language: Plugin = {
  name: "language",
  configureServer(server) {
    server.middlewares.use((request, _response, next) => {
      if (request.headers.host?.startsWith("health.") && request.headers.accept?.includes("text/html")) request.url = "/en.html";
      next();
    });
  },
};

export default defineConfig({
  plugins: [language],
  build: { outDir: "dist", emptyOutDir: true, target: "es2022", rolldownOptions: { input: ["index.html", "en.html"] } },
});
