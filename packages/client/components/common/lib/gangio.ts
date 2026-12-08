import { createSignal } from "solid-js";

/**
 * Plain-text preview of a markdown string (drops formatting symbols, keeps link text)
 */
export function stripMarkdown(text?: string) {
  return String(text ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, "")
    .replace(/(\*\*|__|~~|\|\||\*|`)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Official message sent by Gangio staff from the admin panel.
 * Shown in the Inbox "Unreads" tab with an Official badge.
 */
export interface OfficialMessage {
  id: string;
  title: string;
  body: string;
  created_at: string;
  read: boolean;
}

/**
 * Changelog post published from the admin panel.
 */
export interface RemoteChangelogPost {
  id: string;
  title: string;
  body: string;
  icon?: string;
  image?: string;
  link?: string;
  popup?: boolean;
  date: string;
}

const [messages, setMessages] = createSignal<OfficialMessage[]>([]);

/** All official messages for the current user (newest first). */
export const officialMessages = messages;

/** Official messages the user hasn't read yet. */
export const unreadOfficialMessages = () => messages().filter((m) => !m.read);

/**
 * Fetch official messages for the logged-in user.
 * @param token Session token
 */
export async function refreshOfficialMessages(token?: string) {
  if (!token) return;
  try {
    const res = await fetch("/api/inbox/public/me", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { messages: OfficialMessage[] };
    setMessages(data.messages ?? []);
  } catch {
    // ignore network errors, the inbox just won't show official messages
  }
}

/**
 * Mark official messages as read (all of them when ids is omitted).
 * @param token Session token
 * @param ids Message ids
 */
export async function markOfficialMessagesRead(token?: string, ids?: string[]) {
  if (!token) return;
  setMessages((list) =>
    list.map((m) => (!ids || ids.includes(m.id) ? { ...m, read: true } : m)),
  );
  try {
    await fetch("/api/inbox/public/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ids ? { token, ids } : { token }),
    });
  } catch {
    // ignore
  }
}

/**
 * Fetch published changelog posts (newest first).
 */
export async function fetchChangelogPosts(): Promise<RemoteChangelogPost[]> {
  try {
    const res = await fetch("/api/changelog/public");
    if (!res.ok) return [];
    const data = (await res.json()) as { posts: RemoteChangelogPost[] };
    return data.posts ?? [];
  } catch {
    return [];
  }
}

/**
 * The official Gangio account (sends announcements as DMs). Shown with an
 * "Official" tag instead of the usual bot tag.
 */
export const OFFICIAL_ACCOUNT_ID = "01M9AS91MM8RV0Y6VD9SNDQC4B";

// ==================== GANG SHOP ====================

export interface ShopItem {
  id: string;
  name: string;
  type: "frame" | "name_effect" | "name_font" | "name_color";
  image: string | null;
  style: string | null;
  price: number;
  rarity: "common" | "rare" | "epic" | "legendary";
}

export interface ShopProfile {
  balance: number;
  streak: number;
  can_checkin: boolean;
  next_checkin: number;
  today: { chat: number; voice: number };
  milestones: { key: string; coins: number; done: boolean }[];
  rules: {
    chat_daily_cap: number;
    voice_daily_cap: number;
    voice_secs_per_coin: number;
    referral: number;
    checkin_week_bonus: number;
  };
  equipped: string | null;
  /** Equipped item ids (effect, font) and the chosen colour */
  name_style: { effect: string | null; font: string | null; color: string | null };
  owned: string[];
  items: ShopItem[];
  coins?: number;
}

async function shopCall(
  path: string,
  token: string | undefined,
  body: Record<string, unknown> = {},
): Promise<ShopProfile> {
  const res = await fetch(`/api/shop/public/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as ShopProfile;
}

export const fetchShop = (token?: string) => shopCall("me", token);
export const shopCheckin = (token?: string) => shopCall("checkin", token);
export const shopBuy = (token: string | undefined, item: string) =>
  shopCall("buy", token, { item });
export const shopEquip = (
  token: string | undefined,
  item: string | null,
  slot: ShopItem["type"] = "frame",
) => shopCall("equip", token, { item, slot });
export const shopNameColor = (token: string | undefined, color: string | null) =>
  shopCall("name-color", token, { color });

const [frames, setFrames] = createSignal<Record<string, string>>({});

/**
 * Avatar frame (decoration) URL for a user, if they have one equipped
 * @param userId User ID
 */
export const frameFor = (userId?: string) =>
  userId ? frames()[userId] : undefined;

/**
 * Set a user's frame locally (instant feedback after equipping)
 */
export function setLocalFrame(userId: string, url?: string) {
  setFrames((map) => {
    const next = { ...map };
    if (url) next[userId] = url;
    else delete next[userId];
    return next;
  });
}

/**
 * Refresh everyone's equipped avatar frames
 */
export async function refreshFrames() {
  try {
    const res = await fetch("/api/shop/public/frames", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { frames: Record<string, string> };
    setFrames(data.frames ?? {});
  } catch {
    // ignore
  }
}

// ---------- Channel slowmode ----------
// The upstream API has no slowmode, so Gangio stores it in the admin-panel service.

const [slowmodes, setSlowmodes] = createSignal<Record<string, number>>({});

/**
 * Slowmode in seconds for a channel (0 = off)
 * @param channelId Channel ID
 */
export const slowmodeFor = (channelId?: string) =>
  channelId ? (slowmodes()[channelId] ?? 0) : 0;

/**
 * Refresh slowmode settings for every channel
 */
export async function refreshSlowmode() {
  try {
    const res = await fetch("/api/slowmode/public", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { slowmode: Record<string, number> };
    setSlowmodes(data.slowmode ?? {});
  } catch {
    // ignore
  }
}

/**
 * Change a channel's slowmode (needs Manage Channel)
 */
export async function setChannelSlowmode(
  token: string | undefined,
  channelId: string,
  seconds: number,
) {
  const res = await fetch("/api/slowmode/public/set", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, channel: channelId, seconds }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Couldn't change slowmode");
  setSlowmodes((map) => {
    const next = { ...map };
    if (seconds > 0) next[channelId] = seconds;
    else delete next[channelId];
    return next;
  });
}

// ---------- Name styles (Gang Shop) ----------

export type NameEffect = "red-glow" | "gold-shimmer" | "neon-pulse" | "rainbow" | "fire";
export type NameFont = "orbitron" | "pacifico" | "righteous" | "caveat" | "comfortaa" | "pixel";

export interface NameStyle {
  effect?: NameEffect | null;
  font?: NameFont | null;
  color?: string | null;
}

/** CSS font stacks for purchasable name fonts (loaded from Google Fonts on demand) */
export const NAME_FONTS: Record<NameFont, { family: string; css: string }> = {
  orbitron: { family: "Orbitron:wght@700", css: "'Orbitron', sans-serif" },
  pacifico: { family: "Pacifico", css: "'Pacifico', cursive" },
  righteous: { family: "Righteous", css: "'Righteous', sans-serif" },
  caveat: { family: "Caveat:wght@700", css: "'Caveat', cursive" },
  comfortaa: { family: "Comfortaa:wght@700", css: "'Comfortaa', sans-serif" },
  pixel: { family: "Press+Start+2P", css: "'Press Start 2P', monospace" },
};

let fontsLoaded = false;
/** Add the name fonts stylesheet once, the first time someone uses one */
export function ensureNameFonts() {
  if (fontsLoaded || typeof document === "undefined") return;
  fontsLoaded = true;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href =
    "https://fonts.googleapis.com/css2?" +
    Object.values(NAME_FONTS)
      .map((f) => `family=${f.family}`)
      .join("&") +
    "&display=swap";
  document.head.appendChild(link);
}

const [names, setNames] = createSignal<Record<string, NameStyle>>({});

/**
 * Name style for a user, if they have one
 * @param userId User ID
 */
export function nameStyleFor(userId?: string): NameStyle | undefined {
  if (!userId) return;
  const s = names()[userId];
  if (!s || (!s.effect && !s.font && !s.color)) return;
  if (s.font) ensureNameFonts();
  return s;
}

/** Set a user's name style locally (instant feedback after equipping) */
export function setLocalNameStyle(userId: string, style: NameStyle) {
  setNames((map) => ({ ...map, [userId]: style }));
}

/**
 * Refresh everyone's name styles
 */
export async function refreshNames() {
  try {
    const res = await fetch("/api/shop/public/names", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { names: Record<string, NameStyle> };
    setNames(data.names ?? {});
  } catch {
    // ignore
  }
}

// ---------- Gifts ----------
// A gift is paid up front and sent as a "gangio:gift/<id>" message in a DM,
// which renders as a card the recipient can claim.

export const GIFT_MESSAGE = /^gangio:gift\/([a-f0-9]{16})$/;

export interface GiftOptions {
  balance: number;
  min: number;
  items: ShopItem[];
  recipient_owned: string[];
}

export interface GiftInfo {
  id: string;
  from: string;
  to: string;
  coins: number | null;
  item: ShopItem | null;
  status: "pending" | "claimed" | "refunded";
  mine: boolean;
  expires: string;
}

async function giftCall<T>(path: string, token: string | undefined, body: Record<string, unknown>) {
  const res = await fetch(`/api/shop/public/gift/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

export const giftOptions = (token: string | undefined, to: string) =>
  giftCall<GiftOptions>("options", token, { to });
export const sendGift = (
  token: string | undefined,
  to: string,
  gift: { coins: number } | { item: string },
) => giftCall<{ id: string }>("send", token, { to, ...gift });
export const giftInfo = (token: string | undefined, id: string) =>
  giftCall<GiftInfo>("info", token, { id });
export const claimGift = (token: string | undefined, id: string) =>
  giftCall<ShopProfile & { ok: true }>("claim", token, { id });

// ---------- Server boosts ----------

/** Boost levels (like Discord): boosts needed and emoji slots for each */
export const BOOST_TIERS = [
  { level: 1, boosts: 1, emoji: 150 },
  { level: 2, boosts: 3, emoji: 250 },
  { level: 3, boosts: 6, emoji: 400 },
];
export const BASE_EMOJI = 100;

/** Level reached with this many boosts (0 = none) */
export const boostLevel = (boosts: number) =>
  BOOST_TIERS.filter((t) => boosts >= t.boosts).length;

const [boosts, setBoosts] = createSignal<{
  price: number;
  goal?: number;
  min?: number;
  days: number;
  boosts: Record<string, { level: number; expires: string }>;
}>({ price: 20000, goal: 20000, min: 1000, days: 30, boosts: {} });

/** Coins the pool needs for one boost, the smallest donation and how long a boost lasts */
export const boostPricing = () => ({
  price: boosts().goal ?? boosts().price,
  min: boosts().min ?? 1000,
  days: boosts().days,
});

/**
 * Active boost for a server, if any
 * @param serverId Server ID
 */
export const boostFor = (serverId?: string) =>
  serverId ? boosts().boosts[serverId] : undefined;

/** Emoji slots a server gets */
export const maxEmojiFor = (serverId?: string) => {
  const level = boostLevel(boostFor(serverId)?.level ?? 0);
  return level ? BOOST_TIERS[level - 1].emoji : BASE_EMOJI;
};

/** Boost level of a server (0 = not boosted) */
export const serverBoostLevel = (serverId?: string) =>
  boostLevel(boostFor(serverId)?.level ?? 0);

/**
 * Refresh every server's boost status
 */
export async function refreshBoosts() {
  try {
    const res = await fetch("/api/boosts/public", { cache: "no-store" });
    if (!res.ok) return;
    setBoosts(await res.json());
  } catch {
    // ignore
  }
}

export interface BoostStatus {
  server: string;
  /** number of active boosts */
  level: number;
  tier: number;
  expires: string | null;
  boosters: string[];
  /** who donated in the last 30 days, biggest first */
  contributors?: { user: string; amount: number }[];
  /** the community pool: every `goal` coins becomes a boost */
  pool?: { balance: number; goal: number; min: number; total: number };
  /** boosts created by the last donation */
  boosted?: number;
  vanity: string | null;
  can_manage?: boolean;
  price?: number;
  days?: number;
  balance?: number;
}

async function boostCall(path: string, token: string | undefined, body: Record<string, unknown>) {
  const res = await fetch(`/api/boosts/public/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as BoostStatus;
}

export const boostStatus = (token: string | undefined, server: string) =>
  boostCall("status", token, { server });
/**
 * Donate coins into a server's boost pool
 * @param amount Coins (at least the minimum donation)
 */
export async function donateBoost(token: string | undefined, server: string, amount: number) {
  const s = await boostCall("donate", token, { server, amount });
  if (s.boosted) refreshBoosts();
  return s;
}
export const setVanityInvite = (token: string | undefined, server: string, code: string) =>
  boostCall("vanity", token, { server, code });
