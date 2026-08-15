import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Relative base so the build works at https://<user>.github.io/<repo>/ without
// knowing the repo name. Output goes to docs/ because GitHub Pages can serve
// that folder directly from the branch — no CI, no build step for the user.
export default defineConfig({
  base: "./",
  plugins: [react()],
  resolve: {
    alias: { "@": new URL("./src", import.meta.url).pathname },
    // TypeScript first. Vite's default order tries ".js" before ".ts", so a
    // stray compiled sibling (tsc -b emits one next to each source) would
    // silently win resolution and serve stale code. .gitignore keeps them out
    // of the repo; this keeps them out of the build even if one appears.
    extensions: [".mts", ".ts", ".tsx", ".mjs", ".js", ".jsx", ".json"],
  },
  build: { outDir: "docs", assetsDir: "assets", sourcemap: false },
});
