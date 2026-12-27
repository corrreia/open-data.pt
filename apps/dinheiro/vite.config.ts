import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** `worker.ts` for `pnpm dev`: English at http://money.localhost:5173. */
const language: Plugin = {
  name: "language",
  configureServer(server) {
    server.middlewares.use((request, _response, next) => {
      if (request.headers.host?.startsWith("money.") && request.headers.accept?.includes("text/html")) request.url = "/en.html";
      next();
    });
  },
};

export default defineConfig({
  plugins: [react(), language],
  build: { outDir: "dist", emptyOutDir: true, target: "es2022", rolldownOptions: { input: ["index.html", "en.html"] } },
});
