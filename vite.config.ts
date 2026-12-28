import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { sitePlugin } from "./scripts/site-plugin.ts";

// base: "./" makes the build work whether hosted at a domain root
// or under a GitHub Pages project sub-path (username.github.io/lueckenfinder/).
export default defineConfig({
  base: "./",
  plugins: [sitePlugin(fileURLToPath(new URL(".", import.meta.url))), react()],
  build: {
    target: "es2022",
    sourcemap: true,
  },
});
