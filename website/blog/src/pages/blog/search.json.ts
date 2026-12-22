import { CATEGORIES, allPosts, categoryOf, linkOf } from "../../lib/posts";
export const GET = async () =>
  Response.json((await allPosts()).map((p) => ({ u: linkOf(p), t: p.data.title, d: p.data.description, c: CATEGORIES[categoryOf(p)].name, i: p.data.cover, x: (p.body ?? "").replace(/[#*`>|\[\]()_-]+/g, " ").replace(/\s+/g, " ").slice(0, 4000) })));
