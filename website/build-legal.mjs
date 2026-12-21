// Builds the static legal pages (terms.html ...) from the text in the app's
// own TSX pages, wearing the site's header and footer.
//   node build-legal.mjs            writes *.html and legal-blocks.txt
// legal-blocks.txt lists every translatable block as "page.index<TAB>text";
// legal-i18n.mjs turns translated copies of it into site/legal-<lang>.json.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, "../packages/client/src/interface");
const SITE = "https://gangio.chromemt2.fun";

export const PAGES = [
  { slug: "terms", file: "Terms.tsx", label: "Terms of Service", desc: "Your agreement with Gangio." },
  { slug: "privacy", file: "Privacy.tsx", label: "Privacy Policy", desc: "What we collect and why." },
  { slug: "paid-services", file: "PaidServices.tsx", label: "Gang Coins & Shop Terms", desc: "Coins, shop items, gifts and boosts." },
  { slug: "cookies", file: "Cookies.tsx", label: "Cookie Policy", desc: "How we use cookies and storage." },
  { slug: "acceptable-use", file: "AcceptableUse.tsx", label: "Acceptable Use", desc: "What you can and can't do here." },
  { slug: "guidelines", file: "CommunityGuidelines.tsx", label: "Community Guidelines", desc: "How we keep communities healthy." },
  { slug: "safety", file: "Safety.tsx", label: "Safety Center", desc: "Tools, reporting and resources." },
  { slug: "refunds", label: "Refund Policy", desc: "When and how you can get your money back." },
  { slug: "child-safety", label: "Child Safety", desc: "How we protect minors." },
  { slug: "legal-requests", label: "Legal Requests", desc: "Notices, takedowns and authority requests." },
  { slug: "open-source", label: "Open Source", desc: "Licenses and credits." },
  { slug: "contact", file: "Contact.tsx", label: "Contact", desc: "Reach the team." },
];

const norm = (s) => s.trim().replace(/\s+/g, " ");
export const hash = (s) => { let h = 2166136261; for (const c of norm(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

function prop(tsx, name) {
  const m = tsx.match(new RegExp(`\\n\\s*${name}=(?:"((?:[^"\\\\]|\\\\.)*)"|\\{([A-Z_]+)\\})`));
  if (!m) return undefined;
  if (m[1] !== undefined) return decode(m[1]);
  const c = tsx.match(new RegExp(`const ${m[2]} = "([^"]*)"`));
  return c?.[1];
}

function parseSrc(file) {
  const raw = readFileSync(file, "utf8");
  const cut = raw.indexOf("\n---\n");
  const meta = Object.fromEntries(raw.slice(0, cut).split("\n").filter(Boolean).map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]));
  const body = raw.slice(cut + 5).replace(/\s+/g, " ").replace(/> </g, "><").trim();
  return { title: meta.title, tagline: meta.tagline, summary: meta.summary, updated: meta.updated, body };
}

function parse(page) {
  const srcFile = resolve(here, "legal-src", `${page.slug}.html`);
  if (existsSync(srcFile)) return parseSrc(srcFile);
  const tsx = readFileSync(resolve(src, page.file), "utf8");
  const start = tsx.indexOf("<LegalLayout");
  const open = tsx.indexOf("\n    >", start);
  const end = tsx.indexOf("</LegalLayout>");
  let body = tsx.slice(open + 6, end);
  body = body
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\{" "\}/g, " ")
    .replace(/className=/g, "class=")
    .replace(/&apos;/g, "&#39;")
    .replace(/\s+/g, " ")
    .replace(/> </g, "><")
    .trim();
  if (/\{[^}]*\}/.test(body)) throw new Error(`${page.slug}: JSX expression left in body: ${body.match(/\{[^}]*\}/)[0]}`);
  return {
    title: prop(tsx, "title"),
    tagline: prop(tsx, "tagline"),
    summary: prop(tsx, "summary"),
    updated: prop(tsx, "updated"),
    body,
  };
}

/** Number every text block (h2, h3, p, li) so translations can line up by index */
function mark(body, blocks, slug) {
  let n = 3; // 0 title, 1 tagline, 2 summary
  const out = body.replace(/<(h2|h3|p|li|td|th)(\s[^>]*)?>([\s\S]*?)<\/\1>/g, (all, tag, attrs = "", inner) => {
    if (/<(li|ul|ol|p|h2|h3)[\s>]/.test(inner)) throw new Error(`${slug}: nested block in <${tag}>`);
    const i = n++;
    blocks.push([`${slug}.${i}`, inner.trim()]);
    const id = tag === "h2" ? ` id="s${i}"` : "";
    return `<${tag}${attrs} data-h="${hash(inner)}"${id}>${inner}</${tag}>`;
  });
  return out;
}

const index = readFileSync(resolve(here, "index.html"), "utf8");
const grab = (a, b) => index.slice(index.indexOf(a), index.indexOf(b) + b.length);
const header = grab('<header class="wrap">', "</header>");
const footer = grab("<footer>", "</footer>");
const scripts = [...index.matchAll(/<script defer src="[^"]+"><\/script>/g)].map((m) => m[0]).filter((s) => !s.includes("launch.js"));
const languageBoot = index.match(/<script>\n\(\(\) => \{[\s\S]*?\}\)\(\);\n<\/script>/)[0];

const iso = (s) => (s ? new Date(`${s} UTC`).toISOString().slice(0, 10) : "");

function page(p, data, blocks, k) {
  const url = `${SITE}/${p.slug}`;
  const title = `${data.title} | Gangio`;
  const desc = data.summary.length > 200 ? data.summary.slice(0, 197).replace(/\s\S*$/, "") + "…" : data.summary;
  const nav = PAGES.map(
    (q, j) =>
      `<a href="/${q.slug}"${q.slug === p.slug ? ' aria-current="page"' : ""}><b data-ui="nav.${q.slug}">${esc(q.label)}</b><small data-ui="navd.${q.slug}">${esc(q.desc)}</small></a>`,
  ).join("\n");
  const at = PAGES.findIndex((q) => q.slug === p.slug);
  const prev = PAGES[at - 1];
  const next = PAGES[at + 1];
  const step = (q, dir) =>
    q
      ? `<a class="step ${dir}" href="/${q.slug}"><small data-ui="${dir}">${dir === "prev" ? "Previous" : "Next"}</small><b data-ui="nav.${q.slug}">${esc(q.label)}</b></a>`
      : "<span></span>";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="${url}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Gangio">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/site/cover.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${SITE}/site/cover.jpg">
<link rel="icon" href="/site/favicon.ico">
<link rel="apple-touch-icon" href="/site/app.png?v=purple">
<meta name="theme-color" content="#0b071c">
<link rel="preload" href="/site/head.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/site/launch.css?v=7">
<link rel="stylesheet" href="/site/language.css?v=72b">
<link rel="stylesheet" href="/site/night.css?v=android1">
<link rel="stylesheet" href="/site/legal.css?v=5">
${languageBoot}
<script>try{const p=JSON.parse(localStorage.getItem("gangio.legal")||"{}"),r=document.documentElement;for(const k in p)if(p[k]!=="")r.dataset[k]=p[k]}catch{}</script>
${scripts.join("\n")}
<script defer src="/site/launch.js?v=72"></script>
<script defer src="/site/legal.js?v=75"></script>
<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: title,
    url,
    description: desc,
    dateModified: iso(data.updated) || undefined,
    isPartOf: { "@type": "WebSite", name: "Gangio", url: SITE, publisher: { "@type": "Organization", name: "XCENT, LLC" } },
  })}</script>
</head>
<body id="top" class="legal" data-page="${p.slug}">
<a class="skip" href="#content" data-ui="skip">Skip to content</a>
<div class="progress" aria-hidden="true"><i></i></div>
${header}
<i class="sky" aria-hidden="true" style="display:none"></i>
<main class="doc">
<div class="band"><div class="wrap head">
<div class="topline">
<p class="eyebrow"><span data-ui="eyebrow">Legal</span>${data.updated ? ` · <span data-ui="updated">Last updated</span> <time datetime="${iso(data.updated)}">${esc(data.updated)}</time>` : ""}</p>
<div class="tools">
<div class="theme" role="group" aria-label="Theme" data-ui-label="theme">
<button type="button" data-set="theme" data-val="light" aria-label="Light" data-ui-label="themelight"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button>
<button type="button" data-set="theme" data-val="" aria-label="Automatic" data-ui-label="themeauto"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg></button>
<button type="button" data-set="theme" data-val="dark" aria-label="Dark" data-ui-label="themedark"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg></button>
</div>
<div class="a11y">
<button type="button" class="tbtn" id="a11y-btn" aria-expanded="false" aria-controls="a11y-panel"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="4.5" r="1.8"/><path d="M5 8.5l7 1.5 7-1.5M12 10v4.5M8.5 21l3.5-6.5 3.5 6.5"/></svg><span data-ui="tools">Accessibility</span></button>
<div id="a11y-panel" role="dialog" aria-labelledby="a11y-title" hidden>
<h2 id="a11y-title" data-ui="toolst">Display &amp; accessibility</h2>
<div class="row"><span data-ui="size">Text size</span><div class="step2"><button type="button" data-size="-1" aria-label="Smaller" data-ui-label="sizedown">A&minus;</button><output id="size-val">100%</output><button type="button" data-size="1" aria-label="Larger" data-ui-label="sizeup">A+</button></div></div>
<button type="button" class="sw" role="switch" aria-checked="false" data-toggle="contrast"><span data-ui="contrast">High contrast</span><i></i></button>
<button type="button" class="sw" role="switch" aria-checked="false" data-toggle="spacing"><span data-ui="spacing">Extra spacing</span><i></i></button>
<button type="button" class="sw" role="switch" aria-checked="false" data-toggle="font"><span data-ui="readable">Easy-read font</span><i></i></button>
<button type="button" class="sw" role="switch" aria-checked="false" data-toggle="links"><span data-ui="underline">Underline links</span><i></i></button>
<button type="button" class="sw" role="switch" aria-checked="false" data-toggle="motion"><span data-ui="motion">Reduce motion</span><i></i></button>
<button type="button" class="reset" data-ui="reset">Reset to defaults</button>
</div>
</div>
</div>
</div>
<h1 data-h="${hash(data.title)}">${esc(data.title)}</h1>
<p class="tagline" data-h="${hash(data.tagline)}">${esc(data.tagline)}</p>
</div></div>
<div class="wrap cols">
<aside>
<nav class="policies" aria-label="Policies">
<h2 data-ui="policies">Policies</h2>
${nav}
</nav>
</aside>
<article id="content" tabindex="-1">
<div class="short"><b data-ui="short">In short</b><p data-h="${hash(data.summary)}">${esc(data.summary)}</p></div>
<nav class="toc" aria-label="Contents" hidden><h2 data-ui="toc">Contents</h2><ol></ol></nav>
<div class="text">
${mark(data.body, blocks, p.slug)}
</div>
<div class="help"><div><b data-ui="helpt">Questions about this page?</b><p data-ui="helpd">Our team reads every message sent to the addresses on the contact page.</p></div><a class="btn white" href="/contact" data-ui="helpb">Contact us</a></div>
<div class="steps">${step(prev, "prev")}${step(next, "next")}</div>
</article>
</div>
</main>
${footer}
<button type="button" class="totop" hidden aria-label="Back to top" data-ui-label="top"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button>
</body>
</html>
`;
}

const all = [];
for (const p of PAGES) {
  const data = parse(p);
  const blocks = [
    [`${p.slug}.0`, data.title],
    [`${p.slug}.1`, data.tagline],
    [`${p.slug}.2`, data.summary],
  ];
  const html = page(p, data, blocks, 0);
  writeFileSync(resolve(here, `${p.slug}.html`), html);
  all.push(...blocks);
  console.log(p.slug, blocks.length, "blocks");
}
writeFileSync(resolve(here, "legal-blocks.txt"), all.map(([k, v]) => `${k}\t${v}`).join("\n") + "\n");
