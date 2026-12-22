// npm run new -- guides "How to make a server"
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
const [category, ...words] = process.argv.slice(2), title = words.join(" ").trim();
const known = ["announcements", "product", "updates", "engineering", "community", "guides", "safety"];
if (!known.includes(category) || !title) { console.log(`npm run new -- <category> "<title>"\nCategories: ${known.join(", ")}`); process.exit(1); }
const slug = title.normalize("NFKD").replace(/\p{M}/gu, "").replace(/ı/g, "i").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const dir = new URL(`../src/content/posts/${category}/`, import.meta.url), file = new URL(`${slug}.md`, dir);
if (existsSync(file)) { console.log("That post already exists:", file.pathname); process.exit(1); }
mkdirSync(dir, { recursive: true });
writeFileSync(file, `---\ntitle: ${JSON.stringify(title)}\ndescription: ""\ndate: ${new Date().toISOString()}\ncover: /blog/covers/build.webp\ncoverAlt: ""\ndraft: true\n---\n\nStart with the most useful sentence.\n\n## First section\n\n`);
console.log(`Made src/content/posts/${category}/${slug}.md\nIt will be at /blog/${category}/${slug}. Remove "draft: true" to publish.`);
