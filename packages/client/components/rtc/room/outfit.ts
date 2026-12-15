import type { Outfit } from "./types";

/**
 * Wardrobe: every choice has an id (what's stored and sent) and a label key.
 * Colours are plain hex so the editor can show swatches.
 */
export const SKINS = ["#f8d5c2", "#f1c3a0", "#e0a982", "#c68863", "#a0674a", "#6f4632", "#4a2d22", "#b9a7ff"] as const;
export const HAIR_COLORS = ["#1f1a17", "#4a2f22", "#8a5a3b", "#d9a05b", "#f3dd9b", "#e8e4dc", "#c2413d", "#7c5cff", "#3fa7f5", "#36c48f", "#ff7ab6"] as const;
export const CLOTH_COLORS = ["#7c5cff", "#3b82f6", "#10b981", "#f59e0b", "#e5484d", "#ec4899", "#14b8a6", "#f4f4f5", "#a1a1aa", "#27272a", "#1e3a8a", "#78350f"] as const;

export const HAIRS = ["none", "short", "spiky", "bob", "long", "bun", "mohawk", "curly"] as const;
export const TOPS = ["tee", "hoodie", "jacket", "tank", "sweater", "suit"] as const;
export const SHOES = ["sneakers", "boots", "slides"] as const;
export const HATS = ["none", "cap", "beanie", "crown", "headphones", "cat_ears", "halo", "party"] as const;
export const FACES = ["happy", "chill", "wink", "cool", "surprised", "sleepy"] as const;
export const EXTRAS = ["none", "glasses", "sunglasses", "scarf", "backpack", "wings", "cape"] as const;

export const DEFAULT_OUTFIT: Outfit = {
  skin: SKINS[1],
  hair: "short",
  hairColor: HAIR_COLORS[1],
  top: "hoodie",
  topColor: "#7c5cff",
  bottomColor: "#27272a",
  shoes: "sneakers",
  hat: "none",
  face: "happy",
  extra: "none",
};

const pick = <T,>(list: readonly T[], n: number) => list[Math.abs(n) % list.length];

/** A stable starter outfit from a user id, so nobody looks the same before they dress up */
export function starterOutfit(id: string): Outfit {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const n = (k: number) => (h >>> (k * 3)) & 0xff;
  return {
    skin: pick(SKINS.slice(0, 7), n(0)),
    hair: pick(HAIRS.slice(1), n(1)),
    hairColor: pick(HAIR_COLORS, n(2)),
    top: pick(TOPS, n(3)),
    topColor: pick(CLOTH_COLORS, n(4)),
    bottomColor: pick(["#27272a", "#1e3a8a", "#3f3f46", "#78350f", "#a1a1aa"], n(5)),
    shoes: pick(SHOES, n(6)),
    hat: n(7) % 3 === 0 ? pick(HATS.slice(1, 5), n(8)) : "none",
    face: pick(FACES, n(9)),
    extra: n(10) % 4 === 0 ? pick(["glasses", "scarf", "backpack"], n(4)) : "none",
  };
}

const HEX = /^#[0-9a-f]{6}$/i;
const one = <T extends string>(list: readonly T[], v: unknown, d: T): T => (list.includes(v as T) ? (v as T) : d);

/** Anything from the network or storage, made safe */
export function cleanOutfit(input: unknown, fallback: Outfit = DEFAULT_OUTFIT): Outfit {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const color = (v: unknown, d: string) => (typeof v === "string" && HEX.test(v) ? v : d);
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
    extra: one(EXTRAS, o.extra, fallback.extra as never),
  };
}

export const outfitKey = (o: Outfit) => Object.values(o).join("|");
