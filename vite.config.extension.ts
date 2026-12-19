import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const extensionRoot = path.resolve(__dirname, "src/extension");

/**
 * Static MV3 build. The TanStack Start preview keeps using `vite.config.ts`;
 * this config only emits the loadable extension into `dist-extension/`.
 *
 * Pages (popup + dashboard), the ESM service worker, `manifest.json`, and the
 * icons come from this build. The classic content script is built separately by
 * `vite.config.extension-content.ts` so it stays a single IIFE bundle.
 */
export default defineConfig({
  root: extensionRoot,
  base: "./",
  publicDir: path.resolve(extensionRoot, "public"),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  build: {
    outDir: path.resolve(__dirname, "dist-extension"),
    emptyOutDir: true,
    target: "chrome120",
    sourcemap: false,
    rollupOptions: {
      input: {
        index: path.resolve(extensionRoot, "index.html"),
        popup: path.resolve(extensionRoot, "popup.html"),
        print: path.resolve(extensionRoot, "print.html"),
        background: path.resolve(extensionRoot, "background.ts"),
      },
      output: {
        // The service worker path is fixed in manifest.json, so it must not
        // carry a content hash. Everything else can be hashed under assets/.
        entryFileNames: (chunk) =>
          chunk.name === "background" ? "background.js" : "assets/[name]-[hash].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
});
