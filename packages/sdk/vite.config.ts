import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: "src/index.ts",
      name: "DigitalHuman",
      formats: ["es", "iife"],
      fileName: (format) => (format === "es" ? "dhs.js" : "dhs.iife.js")
    },
    emptyOutDir: false,
    sourcemap: true
  }
});
