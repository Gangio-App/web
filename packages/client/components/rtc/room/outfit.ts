import type { Outfit } from "./types";

/**
 * Wardrobe: every choice has an id (what's stored and sent) and a label key.
 * Colours are plain hex so the editor can show swatches. Ids from before the
 * new characters still work.
 */
export const SKINS = ["#ffe3d3", "#ffd9bd", "#f1c3a0", "#e0a982", "#c68863", "#a0674a", "#6f4632", "#4a2d22", "#c9b8ff"] as const;
export const HAIR_COLORS = ["#2a2430", "#4a2f22", "#8f5b3e", "#d9a05b", "#ffd36b", "#f3efe6", "#e0803a", "#c2413d", "#c9b4ff", "#7c5cff", "#3fa7f5", "#36c48f", "#ffb3cf"] as const;
export const EYE_COLORS = ["#6a45e0", "#3a5fc8", "#2a8fe0", "#2e9a63", "#8a4a22", "#e09a1c", "#e0508f", "#5b5670"] as const;
export const CLOTH_COLORS = ["#7c5cff", "#3b82f6", "#10b981", "#ffd23f", "#ff7a3d", "#e5484d", "#ff7eb0", "#14b8a6", "#f4f4f5", "#a1a1aa", "#2b2d3d", "#2f4486", "#cdb892"] as const;

export const HAIRS = ["none", "short", "spiky", "bob", "long", "bun", "twin", "mohawk", "curly"] as const;
export const TOPS = ["tee", "hoodie", "jacket", "tank", "sweater", "suit", "sailor", "bunny", "frog", "witch", "astro", "knight"] as const;
export const BOTTOMS = ["pants", "shorts", "skirt"] as const;
export const SHOES = ["sneakers", "boots", "slides"] as const;
export const HATS = ["none", "cap", "beanie", "crown", "headphones", "cat_ears", "halo", "party", "bunny", "frog", "witch", "astro"] as const;
export const FACES = ["happy", "chill", "wink", "cool", "surprised", "sleepy", "joy", "sweet", "fang"] as const;
export const EXTRAS = ["none", "scarf", "backpack", "wings", "cape"] as const;
export const EYEWEAR = ["none", "glasses", "sunglasses", "bandage", "heartglasses", "starglasses", "pixelshades", "eyepatch", "monocle"] as const;
export const HANDS = ["none", "lollipop", "boba", "balloon", "icecream", "finger", "wand", "glowstick", "teddy", "tulips", "paw"] as const;

/** Tops that are a whole outfit: they bring their own trousers and shoes */
export const COSTUMES = ["sailor", "bunny", "frog", "witch", "astro", "knight"];

export type Slot = "top" | "hat" | "eyewear" | "hand";

/** What comes from the Gang Shop: `<slot>.<id>`; the shop item's id is `room-<slot>-<id>` */
const SOLD = new Set([
  ...COSTUMES.map((x) => `top.${x}`),
  ...["bunny", "frog", "witch", "astro"].map((x) => `hat.${x}`),
  ...EYEWEAR.slice(4).map((x) => `eyewear.${x}`),
  ...HANDS.slice(2).map((x) => `hand.${x}`),
]);
export const shopItemFor = (slot: string, id: string) => (SOLD.has(`${slot}.${id}`) ? `room-${slot}-${id}` : undefined);

/** The shop item back to what it dresses, e.g. "room-hat-frog" */
export function pieceOf(item: string): { slot: Slot; id: string } | undefined {
  const m = /^room-(top|hat|eyewear|hand)-([a-z]+)$/.exec(item);
  return m && SOLD.has(`${m[1]}.${m[2]}`) ? { slot: m[1] as Slot, id: m[2] } : undefined;
}

export const DEFAULT_OUTFIT: Outfit = {
  skin: SKINS[1],
  hair: "spiky",
  hairColor: HAIR_COLORS[2],
  top: "hoodie",
  topColor: "#7c5cff",
  bottomColor: "#2b2d3d",
  shoes: "sneakers",
  hat: "none",
  face: "happy",
  extra: "none",
  bottom: "pants",
  eyeColor: EYE_COLORS[0],
  eyewear: "none",
  hand: "none",
};

const pick = <T,>(list: readonly T[], n: number) => list[Math.abs(n) % list.length];

/** A stable starter outfit from a user id, so nobody looks the same before they dress up */
export function starterOutfit(id: string): Outfit {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const n = (k: number) => (h >>> (k * 3)) & 0xff;
  return {
    skin: pick(SKINS.slice(0, 8), n(0)),
    hair: pick(HAIRS.slice(1), n(1)),
    hairColor: pick(HAIR_COLORS, n(2)),
    top: pick(TOPS.slice(0, 6), n(3)),
    topColor: pick(CLOTH_COLORS, n(4)),
    bottomColor: pick(["#2b2d3d", "#2f4486", "#3f3f46", "#6e4a3a", "#cdb892"], n(5)),
    shoes: pick(SHOES, n(6)),
    hat: n(7) % 3 === 0 ? pick(HATS.slice(1, 6), n(8)) : "none",
    face: pick(FACES, n(9)),
    extra: n(10) % 5 === 0 ? pick(["scarf", "backpack"], n(4)) : "none",
    bottom: pick(BOTTOMS.slice(0, 2), n(5)),
    eyeColor: pick(EYE_COLORS, n(6)),
    eyewear: n(9) % 5 === 0 ? "glasses" : "none",
    hand: "none",
  };
}

const HEX = /^#[0-9a-f]{6}$/i;
const one = <T extends string>(list: readonly T[], v: unknown, d: T): T => (list.includes(v as T) ? (v as T) : d);

/** Anything from the network or storage, made safe */
export function cleanOutfit(input: unknown, fallback: Outfit = DEFAULT_OUTFIT): Outfit {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const color = (v: unknown, d: string) => (typeof v === "string" && HEX.test(v) ? v : d);
  // glasses used to be an extra
  const old = o.extra === "glasses" || o.extra === "sunglasses" ? o.extra : undefined;
  return {
    skin: color(o.skin, fallback.skin),
    hair: one(HAIRS, o.hair, fallback.hair as never),
    hairColor: color(o.hairColor, fallback.hairColor),
    top: one(TOPS, o.top, fallback.top as never),
    topColor: color(o.topColor, fallback.topColor),
    bottomColor: color(o.bottomColor, fallback.bottomColor),
    shoes: one(SHOES, o.shoes, fallback.shoes as never),
    hat: one(HATS, o.hat, fallback.hat as never),
    face: one(FACES, o.face, fallback.face as never),
    extra: old ? "none" : one(EXTRAS, o.extra, fallback.extra as never),
    bottom: one(BOTTOMS, o.bottom, "pants"),
    eyeColor: color(o.eyeColor, fallback.eyeColor),
    eyewear: one(EYEWEAR, o.eyewear ?? old, "none"),
    hand: one(HANDS, o.hand, "none"),
  };
}

export const outfitKey = (o: Outfit) => Object.values(o).join("|");
