const { createServer } = require("node:http");
const { readFileSync } = require("node:fs");
const sirv = require("sirv");
const serve = sirv("dist_injected", { single: true, brotli: true, gzip: true });
const html = readFileSync("dist_injected/index.html", "utf8");
const api = process.env.VITE_API_URL?.replace(/\/$/, "");
const media = process.env.VITE_MEDIA_URL?.replace(/\/$/, "");
const escape = text => String(text).replaceAll("&", "&amp;").replaceAll('"', "&quot;")
  .replaceAll("<", "&lt;").replaceAll(">", "&gt;");

async function preview(code) {
  const signal = AbortSignal.timeout(2000);
  const origin = new URL(api).origin;
  const response = await fetch(api + "/invites/" + code, { signal, redirect: "error" });
  if (!response.ok) return;
  const invite = await response.json();
  if (!/^[0-9A-Z]{26}$/.test(invite.server_id) || !invite.server_name) return;
  const background = api + "/social/public/invite-bg/" + invite.server_id;
  const custom = await fetch(background, { method: "HEAD", signal, redirect: "error" }).catch(() => null);
  const banner = invite.server_banner?._id;
  const image = custom?.ok && custom.headers.get("content-type")?.startsWith("image/")
    ? background
    : banner && media ? media + "/banners/" + encodeURIComponent(banner) : origin + "/gangio-icon.png";
  const title = escape("Join " + invite.server_name + " on Gangio");
  const url = escape(origin + "/invite/" + code);
  const tags = [
    '<link rel="canonical" href="' + url + '">',
    '<meta property="og:url" content="' + url + '">',
    '<meta property="og:title" content="' + title + '">',
    '<meta name="twitter:title" content="' + title + '">',
    '<meta property="og:image" content="' + escape(image) + '">',
    '<meta name="twitter:image" content="' + escape(image) + '">',
    '<meta name="robots" content="noindex">'
  ];
  return html.replace(/<link[^>]*rel="canonical"[^>]*>|<meta[^>]*(?:property="og:(?:url|title|image[^"]*)"|name="twitter:(?:title|image[^"]*)")[^>]*>/gi, "")
    .replace("</head>", () => tags.join("\n") + "</head>");
}

createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  const match = /^\/invite\/([A-Za-z0-9_-]{1,128})\/?(?:\?|$)/.exec(req.url);
  if (match && (req.method === "GET" || req.method === "HEAD")) {
    const page = await preview(match[1]).catch(() => null);
    if (page) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(page);
    }
  }
  serve(req, res);
}).listen(5000, "0.0.0.0");
