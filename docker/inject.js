const {
  cpSync,
  rmSync,
  readFileSync,
  writeFileSync,
  readdirSync,
} = require("node:fs");
const { join } = require("node:path");

const BUILD_DIR = "dist";
const OUT_DIR = "dist_injected";

// Map of placeholder to env var name
// At build time, Vite replaces import.meta.env.VITE_X with the literal string value.
// We build with placeholder values like "__VITE_API_URL__" so they appear in the output.
const REPLACEMENTS = {
  __VITE_API_URL__: process.env.VITE_API_URL || "",
  __VITE_WS_URL__: process.env.VITE_WS_URL || "",
  __VITE_MEDIA_URL__: process.env.VITE_MEDIA_URL || "",
  __VITE_PROXY_URL__: process.env.VITE_PROXY_URL || "",
  __VITE_HCAPTCHA_SITEKEY__: process.env.VITE_HCAPTCHA_SITEKEY || "",
  __VITE_CFG_ENABLE_VIDEO__: process.env.VITE_CFG_ENABLE_VIDEO || "",
};

// A missing deployment setting must never redirect sign-in to an upstream host.
for (const [key, fallback] of Object.entries({
  __VITE_API_URL__: "https://gangio.chromemt2.fun/api",
  __VITE_WS_URL__: "wss://gangio.chromemt2.fun/ws",
  __VITE_MEDIA_URL__: "https://gangio.chromemt2.fun/autumn",
  __VITE_PROXY_URL__: "https://gangio.chromemt2.fun/january",
})) {
  const url = new URL(REPLACEMENTS[key] || fallback);
  if (!["gangio.chromemt2.fun", "gangio.pro"].includes(url.hostname) ||
      url.protocol !== new URL(fallback).protocol) throw new Error("Invalid Gangio service: " + key);
  REPLACEMENTS[key] = url.href;
}

console.log("Preparing injected build...");

rmSync(OUT_DIR, { recursive: true, force: true });
cpSync(BUILD_DIR, OUT_DIR, { recursive: true });

console.log("Injecting environment variables...");
const files = readdirSync(OUT_DIR, { recursive: true });

for (const file of files) {
  const path = join(OUT_DIR, file);
  if (!path.endsWith(".js") && !path.endsWith(".html")) continue;

  let data = readFileSync(path, "utf-8");
  // The upstream SDK also ships its own default. Never allow calls to escape Gangio.
  const source = data;
  data = data.replaceAll("https://api.revolt.chat", REPLACEMENTS.__VITE_API_URL__)
    .replaceAll("https://old-admin.stoatinternal.com/panel/inspect/", "/#inspect/");
  let modified = data !== source;

  for (const [placeholder, value] of Object.entries(REPLACEMENTS)) {
    if (data.includes(placeholder)) {
      data = data.replaceAll(placeholder, value);
      modified = true;
    }
  }

  if (modified) {
    console.log("Injected:", path);
    writeFileSync(path, data);
  }
}

// sirv negotiates these sidecars. Compress the final bytes after env injection.
const { brotliCompressSync, constants, gzipSync } = require("node:zlib");
for (const file of files) {
  if (!/^assets\/.*\.(js|css|svg|json)$/.test(file)) continue;
  const path = join(OUT_DIR, file);
  const bytes = readFileSync(path);
  if (bytes.length < 1024) continue;
  writeFileSync(path + ".gz", gzipSync(bytes));
  writeFileSync(path + ".br", brotliCompressSync(bytes, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 5 },
  }));
}

console.log("Injection complete.");
