import type { APIContext } from "astro";
import { allPosts, categoryOf, linkOf } from "../../lib/posts";
export const GET = async (c: APIContext) => {
  const posts = await allPosts(), day = (d: Date) => d.toISOString().slice(0, 10);
  const newest = (list: typeof posts) => day(new Date(Math.max(...list.map((p) => +(p.data.updated ?? p.data.date)))));
  const pages = [["/blog", newest(posts)], ...[...new Set(posts.map(categoryOf))].map((id) => [`/blog/${id}`, newest(posts.filter((p) => categoryOf(p) === id))]), ...posts.map((p) => [linkOf(p), day(p.data.updated ?? p.data.date)])];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(([p, d]) => `  <url><loc>${new URL(p, c.site)}</loc><lastmod>${d}</lastmod></url>`).join("\n")}\n</urlset>\n`, { headers: { "content-type": "application/xml" } });
};
