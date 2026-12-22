import type { APIContext } from "astro";
import { CATEGORIES, allPosts, categoryOf, slugOf } from "../../../../lib/posts";
import { shareImage } from "../../../../lib/og";
export async function getStaticPaths() {
  return (await allPosts()).map((post) => ({ params: { category: categoryOf(post), post: slugOf(post) }, props: { title: post.data.title, kind: CATEGORIES[categoryOf(post)].name, cover: post.data.cover } }));
}
export const GET = async ({ props }: APIContext) => new Response(new Uint8Array(await shareImage(props as never)), { headers: { "content-type": "image/jpeg" } });
