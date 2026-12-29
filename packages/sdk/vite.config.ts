import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: "src/index.ts",
      name: "Voctica",
      formats: ["es", "iife"],
      fileName: (format) => (format === "es" ? "voctica.js" : "voctica.iife.js")
    },
    emptyOutDir: false,
    sourcemap: true
  }
});
