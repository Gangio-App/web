# Gangio blog

Every post is one Markdown file. The folder is the category and the file name is the address:
`src/content/posts/guides/hello.md` becomes `/blog/guides/hello`.

1. `npm run new -- guides "How to make a server"` makes a draft.
2. Write it. Add a description (50 to 165 characters), a cover and what the cover shows.
3. Remove `draft: true`.
4. `npm run dev` shows it while you write. `sh tools/publish.sh` puts it online.

Categories: announcements, product, updates, engineering, community, guides, safety.

Covers are 1600 x 900 in `public/blog/covers`. `python tools/covers.py` draws ours.
A post with a future date stays hidden until the first publish after that date.
Add `faq:` with `q` and `a` to a post and it gets a Questions section that search engines can read.

The page address used in links, the sitemap and RSS is `SITE` in `astro.config.mjs`.
