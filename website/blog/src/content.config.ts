import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

export const CATEGORIES = {
  announcements: { name: "Announcements", about: "The big news from Gangio." },
  product: { name: "Product & Features", about: "What's new in the app and how to use it." },
  updates: { name: "Patch Notes", about: "Every fix and improvement, version by version." },
  engineering: { name: "Engineering", about: "How we build Gangio and keep it fast." },
  community: { name: "Community", about: "Who we are and where we're going." },
  guides: { name: "Guides", about: "Short how-tos for servers, voice and streaming." },
  safety: { name: "Safety", about: "Staying safe and in control." },
} as const;

// the folder is the category and the file name is the address: posts/guides/hello.md is /blog/guides/hello
const posts = defineCollection({
  loader: glob({ pattern: "*/*.md", base: "./src/content/posts" }),
  schema: z.object({
    title: z.string().max(90),
    description: z.string().min(50).max(165),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    cover: z.string(),
    coverAlt: z.string(),
    author: z.string().default("The Gangio team"),
    featured: z.boolean().default(false),
    draft: z.boolean().default(false),
    /** Optional words that tie posts together, e.g. ["coins", "shop"] */
    tags: z.array(z.string()).default([]),
    faq: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
  }),
});

export const collections = { posts };
