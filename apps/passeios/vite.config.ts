import { defineConfig, type Plugin } from "vite";

/** `worker.ts` for `pnpm dev`: English at http://trips.localhost:5173. */
const language: Plugin = {
  name: "language",
  configureServer(server) {
    server.middlewares.use((request, _response, next) => {
      if (request.headers.host?.startsWith("trips.") && request.headers.accept?.includes("text/html")) request.url = "/en.html";
      next();
    });
  },
};

export default defineConfig({
  plugins: [language],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2023",
    // three.js is most of the bundle and all of it is needed for the first frame.
    chunkSizeWarningLimit: 900,
    rolldownOptions: { input: ["index.html", "en.html"] },
  },
});
