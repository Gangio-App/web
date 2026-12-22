import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { CATEGORIES, allPosts, categoryOf, linkOf } from "../../lib/posts";
export const GET = async (c: APIContext) =>
  rss({ title: "Gangio Blog", description: "News, patch notes, guides and engineering stories from Gangio.", site: c.site!, trailingSlash: false, customData: "<language>en</language>", items: (await allPosts()).slice(0, 50).map((p) => ({ title: p.data.title, description: p.data.description, pubDate: p.data.date, link: linkOf(p), categories: [CATEGORIES[categoryOf(p)].name] })) });
