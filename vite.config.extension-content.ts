import path from "node:path";

import { defineConfig } from "vite";

/**
 * Content scripts are classic scripts in MV3: no ESM imports at runtime and no
 * shared chunks. A library-mode IIFE build guarantees that, and it must not
 * erase the pages emitted by `vite.config.extension.ts` (hence
 * `emptyOutDir: false`).
 */
export default defineConfig({
  // The library build must not copy the web preview's `public/` (favicon,
  // robots.txt) into the extension output.
  publicDir: false,
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  build: {
    outDir: path.resolve(__dirname, "dist-extension"),
    emptyOutDir: false,
    target: "chrome120",
    sourcemap: false,
    lib: {
      entry: path.resolve(__dirname, "src/extension/content.ts"),
      formats: ["iife"],
      name: "VocaVaultContent",
      fileName: () => "content.js",
    },
  },
});
