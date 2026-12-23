import { lingui as linguiSolidPlugin } from "@lingui-solid/vite-plugin";
import devtools from "@solid-devtools/transform";
import { existsSync, readFileSync, readdirSync } from "node:fs";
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
    {
      // draw Material icon files with our filled set where it has the icon
      name: "gangio-solid-icons",
      enforce: "pre",
      resolveId(id) {
        const icon = /^@material-(?:design-icons\/svg|symbols\/svg-400)\/[a-z-]+\/([a-z_0-9]+)(?:-fill)?\.svg(\?.*)?$/.exec(id);
        if (!icon) return;
        const file = resolve(__dirname, "components/ui/assets/solid", icon[1] + ".svg");
        if (existsSync(file)) return file.replace(/\\/g, "/") + (icon[2] ?? "");
      },
    },
    Inspect(),
    devtools(),
    codegenPlugin(),
    babelMacrosPlugin(),
    solidSvg({
      defaultAsComponent: false,
      // without its viewBox an icon is cut off at any size but its own
      svgo: {
        enabled: true,
        svgoConfig: { plugins: [{ name: "preset-default", params: { overrides: { removeViewBox: false } } }] },
      },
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
        icons: [{ src: `${base}gangio-icon.png`, type: "image/png", sizes: "512x512", purpose: "any" }],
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
