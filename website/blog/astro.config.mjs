import { defineConfig } from "astro/config";
import { gangioPosts } from "./tools/markdown.mjs";

// The one place that knows our address. Canonical links, the sitemap and RSS all use it.
export const SITE = process.env.SITE ?? "https://gangio.chromemt2.fun";

export default defineConfig({
  site: SITE,
  trailingSlash: "never",
  build: { format: "file", assets: "blog/_astro", inlineStylesheets: "never" },
  devToolbar: { enabled: false },
  markdown: { remarkPlugins: [gangioPosts], shikiConfig: { theme: "github-dark" } },
});
