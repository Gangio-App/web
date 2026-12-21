// Turns legal-i18n/<lang>.txt into site/legal-<lang>.json.
// Lines are "ui.<key>:: text" or "h.<hash>:: translated html"; <hash> is the hash of
// the English block (see build-legal.mjs), so a block that is not translated yet just stays English.
//   node legal-i18n.mjs            writes the json files, lists what is still English
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const norm = (s) => s.trim().replace(/\s+/g, " ");
const hash = (s) => { let h = 2166136261; for (const c of norm(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };

const here = dirname(fileURLToPath(import.meta.url));
const blocks = readFileSync(resolve(here, "legal-blocks.txt"), "utf8")
  .trim().split("\n").map((l) => { const t = l.indexOf("\t"); return [l.slice(0, t), l.slice(t + 1)]; });
const tags = (s) => (s.match(/<[^>]+>/g) || []).map((t) => t.replace(/\s+/g, " ")).sort().join("");
let bad = 0;
for (const lang of ["tr", "de", "pl", "ru"]) {
  const file = resolve(here, "legal-i18n", `${lang}.txt`);
  if (!existsSync(file)) continue;
  const out = { ui: {}, h: {} };
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const at = line.indexOf(":: ");
    if (at < 0) continue;
    const key = line.slice(0, at), text = line.slice(at + 3).trim();
    if (key.startsWith("ui.")) out.ui[key.slice(3)] = text;
    else if (key.startsWith("h.")) out.h[key.slice(2)] = text;
  }
  const missing = {};
  let have = 0;
  for (const [key, en] of blocks) {
    const h = hash(en), t = out.h[h];
    const slug = key.slice(0, key.lastIndexOf("."));
    if (t === undefined) { (missing[slug] ||= []).push(key); continue; }
    have++;
    if (tags(t) !== tags(en)) { console.log(lang, "tags differ", key); bad++; }
  }
  writeFileSync(resolve(here, "site", `legal-${lang}.json`), JSON.stringify(out));
  console.log(lang, `${have}/${blocks.length} blocks translated`, Object.entries(missing).map(([s, k]) => `${s}:${k.length}`).join(" "));
}
process.exit(bad ? 1 : 0);
