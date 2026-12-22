import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import sharp from "sharp";

// Share images: made at build time from the title, category and cover. 1200 x 630.
const root = process.cwd();
const font = (p: string) => readFile(join(root, p));
const fonts = Promise.all([
  font("tools/fonts/boldonse.ttf").then((data) => ({ name: "Poster", data, weight: 400 as const, style: "normal" as const })),
  font("tools/fonts/boldonse-ext.ttf").then((data) => ({ name: "Poster Ext", data, weight: 400 as const, style: "normal" as const })),
  font("node_modules/@fontsource/figtree/files/figtree-latin-700-normal.woff").then((data) => ({ name: "Figtree", data, weight: 700 as const, style: "normal" as const })),
]);
const logo = font("tools/fonts/logo.svg").then((b) => `data:image/svg+xml;base64,${b.toString("base64")}`);

const box = (style: Record<string, unknown>, children?: unknown, type = "div", rest = {}) => ({ type, props: { style: { display: "flex", ...style }, children, ...rest } });

export async function shareImage({ title, kind, cover }: { title: string; kind: string; cover: string }) {
  const art = await sharp(join(root, "public", cover)).resize(1120, 630, { fit: "cover" }).png().toBuffer();
  const longest = Math.max(...title.split(" ").map((w) => w.length));
  const size = Math.min(title.length < 24 ? 66 : title.length < 40 ? 56 : title.length < 60 ? 46 : 38, Math.floor(690 / longest));
  const svg = await satori(
    box({ width: 1200, height: 630, padding: 56, alignItems: "center", justifyContent: "space-between", backgroundColor: "#1a0c52", backgroundImage: "radial-gradient(circle at 78% 45%, #7c5cff 0%, #3a1fa8 45%, #1a0c52 85%)", color: "#fff" }, [
      box({ flexDirection: "column", width: 540, height: 518, justifyContent: "space-between" }, [
        box({}, undefined, "img", { src: await logo, width: 168, height: 53 }),
        box({ flexDirection: "column" }, [
          box({ fontFamily: "Figtree", fontSize: 26, color: "#8dffdf", marginBottom: 22 }, kind),
          box({ fontFamily: "Poster, Poster Ext", fontSize: size, lineHeight: 1.42, textTransform: "uppercase", width: 540 }, title),
        ]),
        box({ fontFamily: "Figtree", fontSize: 24, color: "#cfc4ff" }, "Gangio Blog"),
      ]),
      box({ transform: "rotate(3deg)", borderRadius: 34, boxShadow: "0 26px 60px rgba(8,2,40,.55)" }, box({ borderRadius: 34 }, undefined, "img", { src: `data:image/png;base64,${art.toString("base64")}`, width: 500, height: 281 })),
    ]) as never,
    { width: 1200, height: 630, fonts: await fonts },
  );
  return sharp(new Resvg(svg).render().asPng()).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
}
