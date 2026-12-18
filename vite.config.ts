import { paraglideVitePlugin } from "@inlang/paraglide-js";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { registryAliases } from "./src/lib/registry-aliases.ts";

export default defineConfig(({ mode }) => ({
  resolve: {
    alias: {
      ...registryAliases(),
      "@": new URL("./src", import.meta.url).pathname,
    },
  },
  test: {
    server: { deps: { inline: ["@krak-stack/registry"] } },
  },
  plugins: [
    paraglideVitePlugin({
      project: "./project.inlang",
      outdir: "./src/paraglide",
      outputStructure: "locale-modules",
      emitTsDeclarations: true,
    }),
    tailwindcss(),
  ],
  define: {
    __STATUS_DEV__: JSON.stringify(mode === "development"),
  },
  build: {
    outDir: "dist",
    lib: {
      entry: "src/client.ts",
      formats: ["es"],
      fileName: () => "status.js",
      cssFileName: "status",
    },
  },
}));
