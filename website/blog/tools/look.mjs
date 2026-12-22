// Shows the built blog together with the website's own files, the way the server does.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
const dist = fileURLToPath(new URL("../dist", import.meta.url)), site = fileURLToPath(new URL("../..", import.meta.url));
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".xml": "application/xml", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon" };
createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replaceAll("\\", "/");
  const base = path.startsWith("/site/") ? site : dist;
  for (const p of [path, `${path}.html`, "/blog/404.html"]) {
    if (p === "/" || (base === site && p !== path)) continue;
    const body = await readFile(join(base, p)).catch(() => null);
    if (body) return res.writeHead(p.endsWith("404.html") ? 404 : 200, { "content-type": types[extname(p)] ?? "application/octet-stream" }).end(body);
  }
  res.writeHead(404).end();
}).listen(4331, "127.0.0.1");
