import { getCollection, type CollectionEntry } from "astro:content";
import { CATEGORIES } from "../content.config";

export type Post = CollectionEntry<"posts">;
export type CategoryId = keyof typeof CATEGORIES;
export { CATEGORIES };

/** Every published post, newest first. Drafts and future dates show only while developing. */
export async function allPosts() {
  const posts = await getCollection("posts", ({ data }) => import.meta.env.DEV || (!data.draft && data.date <= new Date()));
  return posts.sort((a, b) => +b.data.date - +a.data.date || Number(b.data.featured) - Number(a.data.featured) || a.id.localeCompare(b.id));
}

export const categoryOf = (post: Post) => {
  const id = post.id.split("/")[0] as CategoryId;
  if (!CATEGORIES[id]) throw new Error(`Unknown blog category "${id}" in ${post.id}`);
  return id;
};
export const slugOf = (post: Post) => post.id.split("/")[1];
export const linkOf = (post: Post) => `/blog/${post.id}`;
export const day = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
export const minutes = (post: Post) => Math.max(1, Math.round((post.body ?? "").split(/\s+/).length / 220));
/** Posts that share the most tags, then the same category, then the newest */
export const related = (post: Post, all: Post[], n = 2) => {
  const score = (p: Post) => 2 * p.data.tags.filter((t) => post.data.tags.includes(t)).length + Number(categoryOf(p) === categoryOf(post));
  return all.filter((p) => p.id !== post.id).sort((a, b) => score(b) - score(a)).slice(0, n);
};
/** Posts whose own text links to this one */
export const linkedFrom = (post: Post, all: Post[]) =>
  all.filter((p) => p.id !== post.id && new RegExp(`\\]\\(${linkOf(post)}(?![\\w-])`).test(p.body ?? ""));
