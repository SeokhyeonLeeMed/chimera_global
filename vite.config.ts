import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // GitHub Pages serves the site under /<repository>/: CHIMERA_PAGES=chimera_global (no slashes,
  // which Git Bash on Windows would turn into a path) builds for /chimera_global/
  base: process.env.CHIMERA_PAGES ? `/${process.env.CHIMERA_PAGES}/` : "/",
  plugins: [react()],
  worker: { format: "es" },
  build: { target: "es2022", sourcemap: true },
  server: { host: "127.0.0.1", port: 5317, strictPort: true, allowedHosts: true },
  preview: { host: "127.0.0.1", port: 5318, strictPort: true, allowedHosts: true },
});
