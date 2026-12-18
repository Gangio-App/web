import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

// Include names from JSX and from dynamic menus, including their filled states.
// Keep the original font as an on-demand fallback for server-provided names.
export function generateSymbols(root: string) {
  const dir = resolve(root, "node_modules/@material-symbols/svg-400/outlined");
  const available = new Set(readdirSync(dir));
  const names = new Set(["alternate_email", "tag", "keyboard_arrow_down", "keyboard_arrow_up", "auto_awesome_mosaic", "mobile_lock_portrait", "trophy", "headphones"]);
  for (const folder of ["src", "components"]) {
    const base = resolve(root, folder);
    for (const file of readdirSync(base, { recursive: true, encoding: "utf8" })) {
      if (!/\.tsx?$/.test(file) || /catalogs|node_modules/.test(file)) continue;
      const source = readFileSync(resolve(base, file), "utf8");
      for (const [, name] of source.matchAll(/(?:["']|>\s*)([a-z0-9_]+)(?:["']|\s*<\/Symbol>)/g)) {
        if (available.has(name + ".svg")) names.add(name);
      }
    }
  }
  const symbols: string[] = [];
  for (const name of [...names].sort()) {
    for (const suffix of ["", "-fill"]) {
      const id = name + suffix;
      const filename = available.has(id + ".svg") ? id : name;
      const svg = readFileSync(resolve(dir, filename + ".svg"), "utf8");
      symbols.push(svg.replace(/<svg [^>]+>/, '<symbol id="' + id + '" viewBox="0 -960 960 960">')
        .replace("</svg>", "</symbol>"));
    }
  }
  writeFileSync(resolve(root, "symbols.generated.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg">' + symbols.join("") + "</svg>");
  writeFileSync(resolve(root, "symbols.generated.json"), JSON.stringify([...names].sort()));
}
