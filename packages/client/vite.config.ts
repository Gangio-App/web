import { lingui as linguiSolidPlugin } from "@lingui-solid/vite-plugin";
import devtools from "@solid-devtools/transform";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import babelMacrosPlugin from "vite-plugin-babel-macros";
import Inspect from "vite-plugin-inspect";
import { VitePWA } from "vite-plugin-pwa";
import solidPlugin from "vite-plugin-solid";
import solidSvg from "vite-plugin-solid-svg";

import codegenPlugin from "./codegen.plugin";

import { generateSymbols } from "./symbolSprite";

generateSymbols(__dirname);

const base = process.env.BASE_PATH ?? "/";

// This build's id: the app polls /version.json and offers to update when it changes
const appVersion: string = JSON.parse(readFileSync(resolve(__dirname, "../../package.json"), "utf-8")).version;
// Build count: bump BUILD_NUMBER with each release (0.4.2 build 043)
const buildNumber = readFileSync(resolve(__dirname, "../../BUILD_NUMBER"), "utf-8").trim().padStart(3, "0");
const buildId = `${appVersion}+${buildNumber}+${Date.now().toString(36)}`;

export default defineConfig({
  base,
  define: {
    "import.meta.env.VITE_GANGIO_VERSION": JSON.stringify(appVersion),
    "import.meta.env.VITE_GANGIO_BUILD": JSON.stringify(buildId),
    "import.meta.env.VITE_GANGIO_BUILD_NUMBER": JSON.stringify(buildNumber),
  },
  plugins: [
    {
      name: "gangio-version-json",
      apply: "build",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "version.json",
          source: JSON.stringify({ version: appVersion, build: buildId, number: buildNumber }),
        });
      },
    },
    Inspect(),
    devtools(),
    codegenPlugin(),
    babelMacrosPlugin(),
    solidSvg({
      defaultAsComponent: false,
    }),
    linguiSolidPlugin(),
    solidPlugin(),
    VitePWA({
      srcDir: "src",
      registerType: "autoUpdate",
      filename: "serviceWorker.ts",
      strategies: "injectManifest",
      injectManifest: {
        maximumFileSizeToCacheInBytes: 6000000,
      },
      manifest: {
        name: "Gangio",
        short_name: "Gangio",
        description: "User-first open source chat platform.",
        categories: ["communication", "chat", "messaging"],
        start_url: base,
        orientation: "portrait",
        display_override: ["window-controls-overlay"],
        display: "standalone",
        background_color: "#101823",
        theme_color: "#101823",
        icons: [
          {
            src: `${base}assets/web/android-chrome-192x192.png`,
            type: "image/png",
            sizes: "192x192",
          },
          {
            src: `${base}assets/web/android-chrome-512x512.png`,
            type: "image/png",
            sizes: "512x512",
          },
          {
            src: `${base}assets/web/monochrome.svg`,
            type: "image/svg+xml",
            sizes: "48x48 72x72 96x96 128x128 256x256",
            purpose: "monochrome",
          },
          {
            src: `${base}assets/web/masking-512x512.png`,
            type: "image/png",
            sizes: "512x512",
            purpose: "maskable",
          },
        ],
        // TODO: take advantage of shortcuts
      },
    }),
  ],
  build: {
    target: "esnext",
    rollupOptions: {
      external: ["hast"],
    },
    sourcemap: true,
  },
  optimizeDeps: {
    exclude: ["hast"],
  },
  resolve: {
    alias: {
      "styled-system": resolve(__dirname, "styled-system"),
      ...readdirSync(resolve(__dirname, "components")).reduce(
        (p, f) => ({
          ...p,
          [`@revolt/${f}`]: resolve(__dirname, "components", f),
        }),
        {},
      ),
    },
  },
 });
