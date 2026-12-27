import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const emitPrecacheManifest: Plugin = {
  name: "emit-precache-manifest",
  apply: "build",
  generateBundle(_options, bundle) {
    const appAssets = Object.keys(bundle)
      .filter((fileName) => /\.(js|css)$/.test(fileName))
      .map((fileName) => `/${fileName}`);
    this.emitFile({
      type: "asset",
      fileName: "precache-manifest.json",
      source: JSON.stringify(appAssets),
    });
  },
};

export default defineConfig({
  plugins: [react(), emitPrecacheManifest],
  base: "/",
});
