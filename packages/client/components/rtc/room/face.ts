import { CanvasTexture, Color, SRGBColorSpace } from "three";

import type { Outfit } from "./types";

/**
 * Faces are drawn here and laid onto the head. A picture has three rows: as
 * chosen, with the eyes shut (blinking) and with the mouth open (talking).
 * Coordinates are those of the 2048 px drawing in art/characters/v5/faces.js.
 */
export const FACE_BOX = { x: 340, y: 840, w: 1368, h: 684 };
const PX = 1024; // width of one row

type Eye = "open" | "closed" | "half" | "sharp";

interface Look {
  mouth: "smile" | "open" | "little" | "fang" | "o" | "flat" | "smirk" | "firm" | "grin";
  left?: Eye;
  right?: Eye;
  lashes?: boolean;
  lines?: boolean;
  /** How far the brows move up (or down) */
  brow?: number;
  /** Thick brows drawn down, and no blush */
  bold?: boolean;
}

const SHARP = { left: "sharp", right: "sharp", bold: true, brow: 30 } as const;

const LOOKS: Record<string, Look> = {
  happy: { mouth: "open" },
  chill: { mouth: "little" },
  wink: { mouth: "little", right: "closed" },
  cool: { mouth: "flat", left: "half", right: "half", brow: 34 },
  surprised: { mouth: "o", brow: -46 },
  sleepy: { mouth: "o", left: "closed", right: "closed", brow: 10 },
  joy: { mouth: "open", left: "closed", right: "closed", lines: true },
  sweet: { mouth: "smile", lashes: true, lines: true },
  fang: { mouth: "fang", lashes: true },
  smirk: { mouth: "smirk", ...SHARP },
  firm: { mouth: "firm", ...SHARP },
  grin: { mouth: "grin", ...SHARP },
};

const MOUTH = {
  smile: `<path d="M972 1400q26 34 52 0q26 34 52 0" fill="none" stroke="#7a3340" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/>`,
  open: `<path d="M950 1385Q1024 1408 1098 1385Q1096 1486 1024 1488Q952 1486 950 1385z" fill="#8c2f45" stroke="#6e2536" stroke-width="13" stroke-linejoin="round"/><path d="M976 1455Q1024 1412 1072 1455Q1052 1482 1024 1482Q996 1482 976 1455z" fill="#ff8b9a"/>`,
  little: `<path d="M982 1398Q1024 1440 1066 1398" fill="none" stroke="#7a3340" stroke-width="18" stroke-linecap="round"/>`,
  fang: `<path d="M958 1388Q1024 1402 1090 1388Q1080 1464 1024 1466Q968 1464 958 1388z" fill="#8c2f45" stroke="#6e2536" stroke-width="13" stroke-linejoin="round"/><path d="M1050 1394l30 0l-16 32z" fill="#fff"/>`,
  smirk: `<path d="M966 1412Q1036 1436 1092 1384" fill="none" stroke="#6e2c36" stroke-width="20" stroke-linecap="round"/><path d="M1084 1374l22 16" stroke="#6e2c36" stroke-width="15" stroke-linecap="round"/>`,
  firm: `<path d="M968 1408Q1024 1394 1080 1408" fill="none" stroke="#6e2c36" stroke-width="20" stroke-linecap="round"/>`,
  grin: `<path d="M934 1380Q1024 1400 1114 1380Q1106 1480 1024 1482Q942 1480 934 1380z" fill="#fff" stroke="#6e2536" stroke-width="14" stroke-linejoin="round"/><path d="M946 1430Q1024 1448 1102 1430" fill="none" stroke="#d9c3c0" stroke-width="8"/>`,
  o: `<ellipse cx="1024" cy="1420" rx="30" ry="36" fill="#8c2f45" stroke="#6e2536" stroke-width="12"/>`,
  flat: `<path d="M978 1416Q1036 1428 1080 1396" fill="none" stroke="#7a3340" stroke-width="18" stroke-linecap="round"/>`,
};

const shade = (hex: string, to: string, k: number) => `#${new Color(hex).lerp(new Color(to), k).getHexString()}`;

function eye(x: number, kind: Eye | undefined, o: Look, c: Record<string, string>) {
  const m = x < 1024 ? -1 : 1;
  const y = 1175;
  const w = 128;
  const h = 172;
  if (kind === "closed")
    return `<path d="M${x - w} ${y + 10}Q${x} ${y - 120} ${x + w} ${y + 10}" fill="none" stroke="${c.lash}" stroke-width="40" stroke-linecap="round"/><path d="M${x + m * (w - 6)} ${y - 6}l${m * 46} -26" stroke="${c.lash}" stroke-width="26" stroke-linecap="round"/>`;
  if (kind === "sharp") {
    const [w, h] = [118, 150];
    const [a, b, ix, ox] = [y - h * 0.34, y - h * 0.66, x - m * (w + 16), x + m * (w + 20)];
    const id = m < 0 ? "l" : "r";
    return `<clipPath id="l${id}"><path d="M${ix} ${a}Q${x} ${y - h * 0.92} ${ox} ${b}V${y + h + 30}H${ix}z"/></clipPath><clipPath id="c${id}"><ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}"/></clipPath>
<g clip-path="url(#l${id})"><ellipse cx="${x}" cy="${y}" rx="${w + 8}" ry="${h + 8}" fill="${c.lash}"/><g clip-path="url(#c${id})"><rect x="${x - w}" y="${y - h}" width="${2 * w}" height="${2 * h}" fill="url(#iris)"/>
<ellipse cx="${x}" cy="${y}" rx="${w * 0.46}" ry="${h * 0.5}" fill="${c.pupil}"/><ellipse cx="${x}" cy="${y + h * 0.74}" rx="${w * 0.7}" ry="${h * 0.36}" fill="${c.glow}" opacity=".7"/><path d="M${x - w} ${y - h}h${2 * w}v${h * 0.62}Q${x} ${y - h * 0.4} ${x - w} ${y - h * 0.26}z" fill="${c.lash}" opacity=".45"/>
<ellipse cx="${x - 36}" cy="${y - 38}" rx="34" ry="40" fill="#fff"/><circle cx="${x + 44}" cy="${y + 58}" r="18" fill="#fff"/></g></g>
<path d="M${ix} ${a + 6}Q${x} ${y - h * 0.96} ${ox} ${b}l${m * 34} -26Q${x + m * w * 0.2} ${y - h * 1.22} ${ix - m * 4} ${a - 26}z" fill="${c.lash}" stroke="${c.lash}" stroke-width="10" stroke-linejoin="round"/>`;
  }
  const lid =
    kind === "half"
      ? `<rect x="${x - w - 14}" y="${y - h - 40}" width="${2 * w + 28}" height="${h * 0.78}" fill="${c.skin}"/><path d="M${x - w - 6} ${y - h * 0.42}H${x + w + 6}" stroke="${c.lash}" stroke-width="36" stroke-linecap="round"/>`
      : "";
  const id = m < 0 ? "l" : "r";
  return `<clipPath id="c${id}"><ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}"/></clipPath>
<ellipse cx="${x}" cy="${y}" rx="${w + 8}" ry="${h + 8}" fill="${c.lash}"/><g clip-path="url(#c${id})"><rect x="${x - w}" y="${y - h}" width="${2 * w}" height="${2 * h}" fill="url(#iris)"/>
<ellipse cx="${x}" cy="${y - 6}" rx="${w * 0.52}" ry="${h * 0.56}" fill="${c.pupil}"/><ellipse cx="${x}" cy="${y + h * 0.72}" rx="${w * 0.74}" ry="${h * 0.42}" fill="${c.glow}" opacity=".75"/><path d="M${x - w} ${y - h}h${2 * w}v${h * 0.62}Q${x} ${y - h * 0.72} ${x - w} ${y - h * 0.38}z" fill="${c.lash}" opacity=".55"/>
<ellipse cx="${x - 34}" cy="${y - 72}" rx="45" ry="56" fill="#fff"/><circle cx="${x + 48}" cy="${y + 62}" r="23" fill="#fff"/><circle cx="${x - 50}" cy="${y + 52}" r="11" fill="#fff" opacity=".85"/></g>
<path d="M${x - m * (w + 4)} ${y - h * 0.45}Q${x - m * w * 0.5} ${y - h - 34} ${x + m * w * 0.3} ${y - h - 14}Q${x + m * (w + 6)} ${y - h * 0.82} ${x + m * (w + 44)} ${y - h * 0.58}Q${x + m * (w + 18)} ${y - h * 0.5} ${x + m * (w + 2)} ${y - h * 0.2}Q${x + m * w * 0.6} ${y - h * 0.9} ${x} ${y - h + 18}Q${x - m * w * 0.7} ${y - h * 0.86} ${x - m * (w + 4)} ${y - h * 0.45}z" fill="${c.lash}"/>${o.lashes ? `<path d="M${x + m * (w + 4)} ${y - h * 0.42}l${m * 52} -10" stroke="${c.lash}" stroke-width="20" stroke-linecap="round"/>` : ""}${lid}`;
}

function draw(o: Look, c: Record<string, string>, shut: boolean, talk: boolean) {
  const L = 690;
  const R = 1358;
  const by = 905 + (o.brow ?? 0);
  const { x, y, w, h } = FACE_BOX;
  const brows = o.bold
    ? [L, R]
        .map((q) => {
          const m = q < 1024 ? -1 : 1;
          return `<path d="M${q - m * 104} ${by + 52}Q${q - m * 10} ${by - 26} ${q + m * 128} ${by - 42}Q${q + m * 20} ${by - 86} ${q - m * 112} ${by - 8}z" fill="${c.brow}" stroke="${c.brow}" stroke-width="18" stroke-linejoin="round"/>`;
        })
        .join("")
    : `<path d="M${L - 88} ${by + 18}Q${L - 10} ${by - 48} ${L + 72} ${by - 4}M${R + 88} ${by + 18}Q${R + 10} ${by - 48} ${R - 72} ${by - 4}" fill="none" stroke="${c.brow}" stroke-width="26" stroke-linecap="round" opacity=".9"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PX}" height="${PX / 2}" viewBox="${x} ${y} ${w} ${h}"><defs><linearGradient id="iris" x1="0" y1="0" x2="0" y2="1"><stop offset=".1" stop-color="${c.i0}"/><stop offset=".55" stop-color="${c.i1}"/><stop offset="1" stop-color="${c.i2}"/></linearGradient><radialGradient id="bl"><stop offset="0" stop-color="#ff6f7d" stop-opacity=".62"/><stop offset=".55" stop-color="#ff7d86" stop-opacity=".34"/><stop offset="1" stop-color="#ff8088" stop-opacity="0"/></radialGradient></defs>
<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c.skin}"/>${o.bold ? "" : `<ellipse cx="535" cy="1378" rx="150" ry="98" fill="url(#bl)"/><ellipse cx="1513" cy="1378" rx="150" ry="98" fill="url(#bl)"/>`}${o.lines ? [500, 545, 1478, 1523].map((q) => `<path d="M${q + 12} 1360l-20 36" stroke="#ef5f70" stroke-width="13" stroke-linecap="round" opacity=".8"/>`).join("") : ""}
${eye(L, shut ? "closed" : o.left, o, c)}${eye(R, shut ? "closed" : o.right, o, c)}
${brows}
<ellipse cx="1024" cy="1312" rx="15" ry="10" fill="#e8876f" opacity=".75"/>${MOUTH[talk ? (o.mouth === "open" ? "o" : "open") : o.mouth]}</svg>`;
}

/** The face of one character; the drawing arrives a moment later */
export function faceTexture(o: Outfit) {
  const canvas = document.createElement("canvas");
  canvas.width = PX;
  canvas.height = (PX / 2) * 3;
  const g = canvas.getContext("2d")!;
  g.fillStyle = o.skin;
  g.fillRect(0, 0, canvas.width, canvas.height);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.flipY = false;
  tex.anisotropy = 4;
  const c = {
    skin: o.skin,
    i0: shade(o.eyeColor, "#0a0614", 0.7),
    i1: o.eyeColor,
    i2: shade(o.eyeColor, "#ffffff", 0.55),
    glow: shade(o.eyeColor, "#ffffff", 0.8),
    pupil: shade(o.eyeColor, "#0a0614", 0.86),
    lash: shade(o.hairColor, "#1c1420", 0.85),
    brow: shade(o.hairColor, "#1c1420", 0.35),
  };
  const look = LOOKS[o.face] ?? LOOKS.happy;
  let dead = false;
  tex.addEventListener("dispose", () => (dead = true));
  tex.userData.ready = Promise.all(
    [draw(look, c, false, false), draw(look, c, true, false), draw(look, c, false, true)].map(
      (svg, row) =>
        new Promise<void>((done) => {
          const img = new Image();
          img.onload = () => {
            if (!dead) {
              g.drawImage(img, 0, (row * PX) / 2, PX, PX / 2);
              tex.needsUpdate = true;
            }
            done();
          };
          img.onerror = () => done();
          img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
        }),
    ),
  );
  return tex;
}
