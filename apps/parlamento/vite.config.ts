import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
    // three.js is most of the bundle and all of it is needed for the first frame.
    chunkSizeWarningLimit: 900,
    emptyOutDir: true,
    target: "es2022",
  },
});
