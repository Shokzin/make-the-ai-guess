import { defineConfig } from "vite";

export default defineConfig({
  base: "./", // works on GitHub Pages or any folder
  worker: { format: "es" },
  build: { target: "es2023" },
});
