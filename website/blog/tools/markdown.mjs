// Runs on every post: safe links, no raw HTML, and links between posts.

/** The first time a post says one of these, it links to the page about it. */
export const TERMS = {
  "Gang Coins": "/blog/guides/how-to-get-gang-coins",
  "Gang Shop": "/blog/product/helmets-that-open-up",
  "noise suppression": "/blog/guides/best-voice-settings",
  "make a server": "/blog/guides/how-to-make-a-server",
  Elixir: "/blog/engineering/how-we-scale-messages",
  Genesis: "/features/genesis",
  "3D rooms": "/features/rooms",
};

const SAFE = /^(https?:\/\/|mailto:|\/(?!\/)|#)/i;

export function gangioPosts() {
  return (tree, file) => {
    const here = String(file.path ?? "").replaceAll("\\", "/").replace(/^.*\/posts\//, "/blog/").replace(/\.md$/, "");
    const text = JSON.stringify(tree);
    // a link the writer made by hand wins over an automatic one
    const left = new Map(Object.entries(TERMS).filter(([, to]) => to !== here && !text.includes(`"url":"${to}"`)));
    const walk = (node, linkable) => {
      if (!node.children) return;
      for (let i = 0; i < node.children.length; i++) {
        const child = node.children[i];
        if (child.type === "html") { child.type = "text"; continue; }
        if ((child.type === "link" || child.type === "image" || child.type === "definition") && !SAFE.test(child.url)) child.url = "#";
        if (child.type === "text" && linkable) {
          let first;
          for (const [term, to] of left) {
            const at = child.value.search(new RegExp(`(?<![\\p{L}\\d])${term}(?![\\p{L}\\d])`, "iu"));
            if (at >= 0 && (!first || at < first.at)) first = { at, term, to };
          }
          if (first) {
            left.delete(first.term);
            const end = first.at + first.term.length, v = child.value;
            const link = { type: "link", url: first.to, children: [{ type: "text", value: v.slice(first.at, end) }] };
            node.children.splice(i, 1, { type: "text", value: v.slice(0, first.at) }, link, { type: "text", value: v.slice(end) });
            i++; // the rest of the text is looked at next
          }
          continue;
        }
        walk(child, linkable ? !["link", "heading", "code", "table"].includes(child.type) : child.type === "paragraph" || child.type === "list" ? true : false);
      }
    };
    walk(tree, false);
  };
}
