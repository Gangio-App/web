import { createSignal } from "solid-js";
import type { API } from "stoat.js";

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
/** Gennie, Gangio's built-in app (report updates, support, voice AFK): tagged APP, not BOT */
export const GENNIE_ID = "01M9WWT7CGJCYDVE3KT4ZEVSHK";

// ==================== GANG SHOP ====================

export interface ShopItem {
  id: string;
  name: string;
  type: "frame" | "name_effect" | "name_font" | "name_color" | "vibe" | "nameplate" | "profile_frame" | "profile_effect" | "room_item" | "sticker_pack";
  image: string | null;
  style: string | null;
  /** Vibe packs: the emojis and text the pack sets */
  preset?: { emojis: { u: string }[]; text: string; color?: string } | null;
  price: number;
  rarity: "common" | "rare" | "epic" | "legendary" | "mythic";
  /** Set the item belongs to, e.g. "countries" */
  collection?: string | null;
  /** For the shop's search and color filter; set in the admin panel */
  colors?: string[];
  tags?: string[];
  is_new?: boolean;
}

/** A set of items sold together for less; full_price is what they cost one by one */
export interface ShopBundle {
  id: string;
  name: string;
  tagline: string | null;
  accent: string | null;
  art: string | null;
  items: string[];
  price: number;
  full_price: number;
}

// Include the completion reward in display counts only. Pricing uses paid SKUs.
export interface ShopProfile {
  balance: number;
  streak: number;
  can_checkin: boolean;
  next_checkin: number;
  today: { chat: number; voice: number };
  milestones: { key: string; coins: number; done: boolean }[];
  /** Set after a purchase that completed the "buy your first item" challenge */
  challenge_bonus?: number;
  rules: {
    chat_daily_cap: number;
    voice_daily_cap: number;
    voice_secs_per_coin: number;
    referral: number;
    checkin_week_bonus: number;
  };
  equipped: string | null;
  equipped_nameplate?: string | null;
  equipped_profile_frame?: string | null;
  equipped_profile_effect?: string | null;
  /** Equipped item ids (effect, font) and the chosen colour */
  name_style: { effect: string | null; font: string | null; color: string | null };
  owned: string[];
  items: ShopItem[];
  bundles?: ShopBundle[];
  coins?: number;
  /** Genesis members' discount on purchases, e.g. 0.1 */
  genesis_discount?: number;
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
export const shopBuyBundle = (token: string | undefined, bundle: string) =>
  shopCall("buy_bundle", token, { bundle });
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

const [plates, setPlates] = createSignal<Record<string, string>>({});

/**
 * Nameplate (animated strip behind the name) URL for a user, if they have one
 * @param userId User ID
 */
export const plateFor = (userId?: string) => (userId ? plates()[userId] : undefined);

/** Set a user's nameplate locally (instant feedback after equipping) */
export function setLocalPlate(userId: string, url?: string) {
  setPlates((map) => {
    const next = { ...map };
    if (url) next[userId] = url;
    else delete next[userId];
    return next;
  });
}

/**
 * Refresh everyone's equipped nameplates
 */
export async function refreshNameplates() {
  try {
    const res = await fetch("/api/shop/public/nameplates", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { plates: Record<string, string> };
    setPlates(data.plates ?? {});
  } catch {
    // ignore
  }
}

// ---------- Profile frames ----------
// Pieces drawn around a whole profile card. url is a folder with corner.webp
// and crest.webp; color is the iron edge drawn between them.

export interface ProfileFrame {
  url: string;
  color: string | null;
}

const [pframes, setPframes] = createSignal<Record<string, ProfileFrame>>({});

/** A user's profile frame, if they wear one */
export const profileFrameFor = (userId?: string) => (userId ? pframes()[userId] : undefined);

/** The frame an item stands for */
export const profileFrameOf = (item?: ShopItem | null): ProfileFrame | undefined =>
  item?.type === "profile_frame" && item.image ? { url: item.image, color: item.style ?? null } : undefined;

/** Set a user's profile frame locally (instant feedback after equipping) */
export function setLocalProfileFrame(userId: string, frame?: ProfileFrame) {
  setPframes((map) => {
    const next = { ...map };
    if (frame) next[userId] = frame;
    else delete next[userId];
    return next;
  });
}

// ---------- Profile effects: an animation played over a profile card ----------

export interface ProfileEffectInfo {
  /** Preserve the flight path outside the portrait in Dragon Hoard previews. */
  flight?: boolean;
  /** which animation (see profileEffects.ts) */
  key: string;
  /** folder with the animation's frames, if it has any */
  url: string;
}

const [peffects, setPeffects] = createSignal<Record<string, ProfileEffectInfo>>({});

/** A user's profile effect, if they wear one */
export const profileEffectFor = (userId?: string) => (userId ? peffects()[userId] : undefined);

/** The effect an item stands for (its image is ".../<key>") */
export const profileEffectOf = (item?: ShopItem | null): ProfileEffectInfo | undefined => {
  if (item?.type !== "profile_effect" || !item.image) return undefined;
  const key = item.image.split("/").filter(Boolean).pop() ?? "";
  return { key, flight: /dragon[\s_-]*hoard/i.test([item.collection, item.name, item.id].join(" ")), url: `/shop-assets/profile-effects/${key}` };
};

/** A still picture of an effect for tiles, if it has one */
export const effectPoster = (info?: ProfileEffectInfo) => {
  if (info && /^mercury-flight-(blue|red|green|pink)$/.test(info.key))
    return `${info.url}/key.png`;
  if (info?.key === "genesis-eclipse") return "/shop-assets/genesis-orbit/crest.webp";
  // a clip has its icon beside it, under the same name
  if (info?.key.endsWith(".webm")) return info.url.replace(/\.webm$/, ".webp");
  const frame = info && POSTER_FRAMES[info.key];
  return frame ? `${info.url}/${frame}.webp` : undefined;
};

/** The frame that shows each rendered effect at its fullest */
const POSTER_FRAMES: Record<string, string | undefined> = {
  "porcelain-bloom": "0035",
  "cyber-sakura": "0035",
  heartstrings: "0047",
  ravenna: "0025",
};

/** Set a user's profile effect locally (instant feedback after equipping) */
export function setLocalProfileEffect(userId: string, effect?: ProfileEffectInfo) {
  setPeffects((map) => {
    const next = { ...map };
    if (effect) next[userId] = effect;
    else delete next[userId];
    return next;
  });
}

/** Refresh everyone's equipped profile effects */
export async function refreshProfileEffects() {
  try {
    const res = await fetch("/api/shop/public/profile-effects", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { effects: Record<string, ProfileEffectInfo> };
    setPeffects(data.effects ?? {});
  } catch {
    // ignore
  }
}

/** Refresh everyone's equipped profile frames */
export async function refreshProfileFrames() {
  try {
    const res = await fetch("/api/shop/public/profile-frames", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { frames: Record<string, ProfileFrame> };
    setPframes(data.frames ?? {});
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
export const GENESIS_GIFT_MESSAGE = /^gangio:genesis-gift\/([a-f0-9]{16})$/;

export interface GenesisGiftPending {
  id: string;
  from: string;
  from_name: string;
  from_username: string | null;
  days: number;
  at: string;
}

const [activeGenesisGift, setActiveGenesisGift] = createSignal<GenesisGiftPending>();
export { activeGenesisGift, setActiveGenesisGift };
export function triggerGenesisGiftPopup(gift: GenesisGiftPending) {
  setActiveGenesisGift(gift);
}

const [activeShopGift, setActiveShopGift] = createSignal<GiftInfo>();
export { activeShopGift, setActiveShopGift };
export function triggerShopGiftPopup(gift: GiftInfo) {
  setActiveShopGift(gift);
}

export interface GenesisGiftInfo {
  id: string;
  from: string;
  from_name: string;
  to: string;
  days: number;
  status: "pending" | "claimed" | "refunded";
  mine: boolean;
  at: string;
}

async function billingGiftCall<T>(path: string, token: string | undefined, body: Record<string, unknown> = {}) {
  const res = await fetch(`/api/billing/public/gift/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

export const pendingGenesisGifts = (token: string | undefined) =>
  billingGiftCall<{ gifts: GenesisGiftPending[] }>("pending", token);
export const sentGenesisGift = (token: string | undefined, to: string) =>
  billingGiftCall<{ gift: { id: string; days: number; status: string } | null }>("sent", token, { to });
export const genesisGiftInfo = (token: string | undefined, id: string) =>
  billingGiftCall<GenesisGiftInfo>("info", token, { id });
export const claimGenesisGift = (token: string | undefined, id: string) =>
  billingGiftCall<{ ok: true; days: number; until: string; from: string }>("claim", token, { id });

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
  /** set when the gift is a whole bundle; item is then its face piece */
  bundle?: { id: string; name: string; items: ShopItem[] } | null;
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
  gift: { coins: number } | { item: string } | { bundle: string },
) => giftCall<{ id: string }>("send", token, { to, ...gift });
export const giftInfo = (token: string | undefined, id: string) =>
  giftCall<GiftInfo>("info", token, { id });
export const claimGift = (token: string | undefined, id: string) =>
  giftCall<ShopProfile & { ok: true }>("claim", token, { id });

// ---------- Wishlists ----------

export interface WishlistData {
  ids: string[];
  items: ShopItem[];
  owned: string[];
  balance: number;
}

const [myWishlist, setMyWishlist] = createSignal<string[]>([]);
export { myWishlist, setMyWishlist };

async function wishlistCall<T>(path: string, token: string | undefined, body: Record<string, unknown> = {}) {
  const res = await fetch(`/api/shop/public/wishlist/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

export const fetchWishlist = (token: string | undefined, user?: string) =>
  wishlistCall<WishlistData>("get", token, user ? { user } : {});

export async function refreshMyWishlist(token: string | undefined) {
  if (!token) return;
  try {
    const data = await fetchWishlist(token);
    setMyWishlist(data.ids ?? []);
  } catch {
    // ignore while offline
  }
}

export async function toggleWishlistItem(token: string | undefined, item: string) {
  const prev = myWishlist();
  const has = prev.includes(item);
  setMyWishlist(has ? prev.filter((id) => id !== item) : [...prev, item]);
  try {
    const res = await wishlistCall<{ saved: boolean; ids: string[] }>("toggle", token, { item });
    setMyWishlist(res.ids ?? []);
    return res.saved;
  } catch (e) {
    setMyWishlist(prev);
    throw e;
  }
}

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
  /** channel where "X boosted the server" is posted */
  announce_channel?: string | null;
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
/** Pick (or clear with null) the boost announcement channel */
export const setBoostAnnounce = (token: string | undefined, server: string, channel: string | null) =>
  boostCall("announce", token, { server, channel });
/** System message marker for boost announcements: gangio:boost/<user>/<new level or 0> */
export const BOOST_MESSAGE = /^gangio:boost\/([0-9A-Z]{26})\/(\d)$/;

// ---------- Social: polls, forwards, super reactions, server tags, booster tenure ----------

// ---------- Birthday (Gangio is 13+) ----------
export interface BirthdayStatus {
  set: boolean;
  dob: string | null;
  underage: boolean;
}
export const birthdayStatus = (token: string | undefined) =>
  socialCall<BirthdayStatus>("birthday/get", token, {});
/** Throws with `underage` set when the person is under 13 */
export async function saveBirthday(token: string | undefined, dob: string) {
  const res = await fetch("/api/social/public/birthday/set", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, dob }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? "Request failed"), { underage: !!data.underage });
}

export const fetchFriendSuggestions = (token: string) =>
  socialCall<{ ids: string[] }>("friend-suggestions", token, {});

async function socialCall<T>(path: string, token: string | undefined, body: Record<string, unknown>) {
  const res = await fetch(`/api/social/public/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

/** Voice room outfits by user id (raw, the room cleans them) */
export async function roomOutfits(token: string | undefined, users: string[]) {
  if (!users.length) return {} as Record<string, unknown>;
  const r = await socialCall<{ outfits: Record<string, unknown> }>("room/outfits", token, { users });
  return r.outfits;
}
/** Save our own voice room outfit */
export const saveRoomOutfit = (token: string | undefined, outfit: object) => socialCall("room/outfit", token, { outfit });
/** The room a voice channel uses */
export async function roomTheme(token: string | undefined, channel: string) {
  return (await socialCall<{ theme: string }>("room/get", token, { channel })).theme;
}
/** Change a voice channel's room (needs Manage Server) */
export const setRoomTheme = (token: string | undefined, channel: string, theme: string) =>
  socialCall("room/set", token, { channel, theme });

/** AFK lengths a server can pick, in minutes */
export const AFK_MINUTES = [1, 5, 15, 30, 60] as const;
export interface AfkSettings {
  /** Voice channel idle people are moved to, null when the server has none */
  channel: string | null;
  /** Minutes without talking before they're moved */
  minutes: number;
}
/** Bound session lookups when switching between large communities. */
class LookupCache<T> extends Map<string, T> {
  constructor(private limit: number) { super(); }
  set(key: string, value: T) {
    this.delete(key);
    if (this.size >= this.limit) this.delete(this.keys().next().value!);
    return super.set(key, value);
  }
}

const afkCache = new LookupCache<{ at: number; value: Promise<AfkSettings> }>(80);
/** A server's AFK settings (members can read them), cached for a few minutes */
export function afkSettings(token: string | undefined, server: string, fresh = false) {
  const hit = afkCache.get(server);
  if (!fresh && hit && Date.now() - hit.at < 5 * 60_000) return hit.value;
  const value = socialCall<AfkSettings>("afk/get", token, { server }).catch(() => ({ channel: null, minutes: 5 }));
  afkCache.set(server, { at: Date.now(), value });
  return value;
}
/** Change a server's AFK settings (needs Manage Server) */
export async function setAfkSettings(token: string | undefined, server: string, value: AfkSettings) {
  await socialCall("afk/set", token, { server, ...value });
  afkCache.set(server, { at: Date.now(), value: Promise.resolve(value) });
}

/** Poll message marker */
export const POLL_MESSAGE = /^gangio:poll\/([a-f0-9]{16})$/;
/** Forwarded message marker */
export const FORWARD_MESSAGE = /^gangio:fwd\/([a-f0-9]{16})$/;

export interface Poll {
  id: string;
  channel: string;
  author: string;
  question: string;
  multi: boolean;
  options: { id: string; text: string }[];
  counts: Record<string, number>;
  voters: number;
  ends: string | null;
  closed: boolean;
  mine: string[];
}

export const createPoll = (
  token: string | undefined,
  body: { channel: string; question: string; options: string[]; multi: boolean; hours: number },
) => socialCall<Poll>("poll/create", token, body);
export const pollInfo = (token: string | undefined, id: string, channel: string) =>
  socialCall<Poll>("poll/info", token, { id, channel });
export const votePoll = (token: string | undefined, id: string, options: string[]) =>
  socialCall<Poll>("poll/vote", token, { id, options });
export const endPoll = (token: string | undefined, id: string) =>
  socialCall<Poll>("poll/end", token, { id });

export interface ForwardSnapshot {
  id: string;
  content: string;
  message: string;
  created: string;
  attachments: (Pick<API.File, "_id" | "tag" | "filename" | "content_type" | "size"> & { metadata?: API.File["metadata"] })[];
  embeds?: API.Embed[];
  author: { id: string | null; username: string; display_name?: string | null; avatar: string | null } | null;
  source: { channel: string; name: string | null; dm: boolean; server: { id: string; name: string; icon: string | null } | null } | null;
}

export const createForward = (token: string | undefined, channel: string, message: string) =>
  socialCall<{ id: string }>("forward/create", token, { channel, message });

const forwardCache = new LookupCache<Promise<ForwardSnapshot | null>>(100);
/** Snapshot of a forwarded message (cached) */
export function forwardInfo(id: string) {
  if (!forwardCache.has(id)) {
    forwardCache.set(
      id,
      fetch(`/api/social/public/forward/${id}`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    );
  }
  return forwardCache.get(id)!;
}

/** Coins a super reaction costs */
export const SUPER_COST = 50;

export const superReact = (token: string | undefined, channel: string, message: string, emoji: string) =>
  socialCall<{ balance: number; cost: number }>("super", token, { channel, message, emoji });

const [supers, setSupers] = createSignal<Record<string, Record<string, Record<string, number>>>>({});
/** Super reaction counts for a message: { emoji: count } */
export const supersFor = (channel: string, message: string) => supers()[channel]?.[message];

/** A burst to play: bumped whenever someone super reacts */
const [burst, setBurst] = createSignal<{ message: string; emoji: string; at: number }>();
export const superBurst = burst;
export const playSuperBurst = (message: string, emoji: string) => setBurst({ message, emoji, at: Date.now() });

/** Live poll vote counts pushed from the stream */
const [pollLive, setPollLive] = createSignal<Record<string, { counts: Record<string, number>; voters: number; closed?: boolean }>>({});
export const livePoll = (id: string) => pollLive()[id];

let stream: { channel: string; source: EventSource; users: number } | undefined;

/**
 * Follow a channel's live social events (super reactions, poll votes).
 * Returns a function to stop following.
 */
export function watchChannelSocial(channel: string) {
  fetch(`/api/social/public/supers/${channel}`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : {}))
    .then((map) => setSupers((s) => ({ ...s, [channel]: map })))
    .catch(() => {});

  if (stream?.channel === channel) {
    stream.users++;
  } else {
    stream?.source.close();
    const source = new EventSource(`/api/social/public/stream/${channel}`);
    source.onmessage = (e) => {
      try {
        const ev = JSON.parse(e.data);
        if (ev.type === "super") {
          setSupers((s) => {
            const ch = { ...(s[channel] ?? {}) };
            const m = { ...(ch[ev.message] ?? {}) };
            m[ev.emoji] = (m[ev.emoji] ?? 0) + 1;
            ch[ev.message] = m;
            return { ...s, [channel]: ch };
          });
          playSuperBurst(ev.message, ev.emoji);
        } else if (ev.type === "poll") {
          setPollLive((p) => ({ ...p, [ev.id]: { counts: ev.counts, voters: ev.voters, closed: ev.closed } }));
        }
      } catch {
        // ignore
      }
    };
    stream = { channel, source, users: 1 };
  }

  return () => {
    if (stream?.channel !== channel) return;
    stream.users--;
    if (stream.users <= 0) {
      stream.source.close();
      stream = undefined;
    }
  };
}

export interface ServerTag {
  tag: string;
  name: string;
  icon: string | null;
  /** "server" (server icon), "custom" (uploaded icon) or "sym:<symbol>" */
  badge?: string;
  color?: string | null;
  /** Version of the uploaded icon */
  v?: string | null;
}

/** Colours a server tag can use */
export const TAG_COLORS = [
  "#f472b6", "#fb7185", "#f97316", "#fbbf24", "#a3e635", "#34d399",
  "#2dd4bf", "#38bdf8", "#818cf8", "#a78bfa", "#e879f9", "#cbd5e1",
];

/** URL of a server's uploaded tag icon */
export const tagIconURL = (server: string, v?: string | null) =>
  `/api/social/public/tag-icon/${server}${v ? `?v=${v}` : ""}`;

export interface ServerTagConfig {
  tag: string | null;
  badge: string;
  color: string | null;
  enabled: boolean;
  v: string | null;
  wearers: number;
  level: number;
  unlock: number;
  symbols: string[];
}

const [tags, setTags] = createSignal<{ servers: Record<string, ServerTag>; users: Record<string, string>; level: number }>({
  servers: {},
  users: {},
  level: 2,
});

/** Server tag a user is wearing */
export const tagFor = (userId?: string) => {
  const server = userId ? tags().users[userId] : undefined;
  return server ? { server, ...tags().servers[server] } : undefined;
};
/** Tag set on a server (only while it's boosted enough) */
export const serverTagOf = (serverId?: string) => (serverId ? tags().servers[serverId] : undefined);
/** Boost level needed for server tags */
export const tagLevel = () => tags().level;

export async function refreshTags() {
  try {
    const res = await fetch("/api/social/public/tags", { cache: "no-store" });
    if (res.ok) setTags(await res.json());
  } catch {
    // ignore
  }
}

export const tagOptions = (token: string | undefined) =>
  socialCall<{ options: (ServerTag & { server: string })[]; current: string | null; level: number }>("tag/options", token, {});
export async function wearTag(token: string | undefined, server: string | null) {
  const r = await socialCall<{ current: string | null }>("tag/wear", token, { server });
  refreshTags();
  return r;
}
export const serverTagConfig = (token: string | undefined, server: string) =>
  socialCall<ServerTagConfig>("tag/get", token, { server });

export async function saveServerTag(
  token: string | undefined,
  server: string,
  body: { tag: string; badge: string; color: string | null; enabled: boolean; icon?: string } | { remove: true },
) {
  const r = await socialCall<Partial<ServerTagConfig>>("tag/set", token, { server, ...body });
  refreshTags();
  return r;
}

/** Booster badge steps, in months of continuous boosting */
export const BOOSTER_STEPS = [0, 1, 2, 3, 6, 9, 12, 18, 24];

const [boosters, setBoosters] = createSignal<Record<string, { since: string; months: number }>>({});
/** Booster tenure of a user, if they're boosting */
export const boosterFor = (userId?: string) => (userId ? boosters()[userId] : undefined);
/** Show the badge right away after boosting (the public list is cached for a few minutes) */
export function markBooster(userId: string) {
  if (boosters()[userId]) return;
  setBoosters({ ...boosters(), [userId]: { since: new Date().toISOString(), months: 0 } });
}

const BOOSTER_HUES = [0, 25, 50, 80, 115, 150, 185, 215, -100];
/** Step on the booster ladder (0 = under a month) */
export const boosterStep = (months: number) => BOOSTER_STEPS.filter((m) => months >= m).length - 1;
/** CSS filter that tints the booster gem for its tenure */
export const boosterFilter = (months: number) => {
  const step = boosterStep(months);
  return `hue-rotate(${BOOSTER_HUES[step]}deg) saturate(${1 + step * 0.06})`;
};

export async function refreshBoosters() {
  try {
    const res = await fetch("/api/social/public/boosters", { cache: "no-store" });
    if (res.ok) setBoosters(await res.json());
  } catch {
    // ignore
  }
}

/** Upload limit (bytes) for a channel: boosted servers get more */
export const UPLOAD_LIMITS = [20_000_000, 50_000_000, 100_000_000, 200_000_000];
/** Genesis members can upload this much anywhere */
export const GENESIS_UPLOAD_LIMIT = 400_000_000;
export const uploadLimitFor = (serverId?: string) => UPLOAD_LIMITS[serverBoostLevel(serverId)] ?? UPLOAD_LIMITS[0];

// ---------- Server perks: boost goal bar, invite background, welcome screen ----------

export interface WelcomeChannel {
  channel: string;
  emoji: string;
  text: string;
}
export interface WelcomeRole {
  role: string;
  emoji: string;
  text: string;
}
export interface WelcomeScreen {
  enabled: boolean;
  description: string;
  channels: WelcomeChannel[];
  /** roles members choose for themselves */
  roles?: WelcomeRole[];
}
export interface ServerPerks {
  progress_bar: boolean;
  invite_bg_v: string | null;
  /** only set while enabled */
  welcome: WelcomeScreen | null;
  /** active boosts */
  boosts: number;
  level: number;
  tiers: number[];
  pool: { balance: number; goal: number };
}
/** Boost level needed for an invite background */
export const INVITE_BG_LEVEL = 1;

const [perks, setPerks] = createSignal<Record<string, ServerPerks>>({});
const perksLoading = new Map<string, number>();

/** Perks of a server (loads them the first time; refetches after a minute) */
export function perksFor(serverId?: string) {
  if (!serverId) return undefined;
  const at = perksLoading.get(serverId) ?? 0;
  if (Date.now() - at > 60_000) {
    perksLoading.set(serverId, Date.now());
    void refreshPerks(serverId);
  }
  return perks()[serverId];
}

export async function refreshPerks(serverId: string) {
  try {
    const res = await fetch(`/api/social/public/perks/${serverId}`, { cache: "no-store" });
    if (res.ok) {
      const body = (await res.json()) as ServerPerks;
      setPerks((p) => ({ ...p, [serverId]: body }));
    }
  } catch {
    // ignore
  }
}

/** URL of a server's invite background */
export const inviteBgURL = (server: string, v?: string | null) =>
  `/api/social/public/invite-bg/${server}${v ? `?v=${v}` : ""}`;

export const perksConfig = (token: string | undefined, server: string) =>
  socialCall<Omit<ServerPerks, "welcome"> & { welcome: WelcomeScreen; invite_level: number }>("perks/get", token, { server });

export async function savePerks(
  token: string | undefined,
  server: string,
  body: { progress_bar?: boolean; welcome?: WelcomeScreen },
) {
  const r = await socialCall<{ success: true }>("perks/set", token, { server, ...body });
  await refreshPerks(server);
  return r;
}

/** Should the welcome screen open? Our server says yes once per server, so it can't come back on another device */
export const shouldWelcome = (token: string | undefined, server: string) =>
  socialCall<{ show: boolean }>("perks/welcome-show", token, { server });

/** Pick which of the offered roles you want (the rest are removed) */
export const pickWelcomeRoles = (token: string | undefined, server: string, roles: string[]) =>
  socialCall<{ roles: string[] }>("perks/pick-roles", token, { server, roles });

export async function saveInviteBg(token: string | undefined, server: string, body: { image: string } | { remove: true }) {
  const r = await socialCall<{ invite_bg_v: string | null }>("perks/invite-bg", token, { server, ...body });
  await refreshPerks(server);
  return r;
}

/* ---------- channel metadata (Link / Media kinds & custom icons) ---------- */

export interface ChannelMeta {
  kind?: "link" | "media";
  url?: string;
  icon?: string;
  color?: string;
}

const [channelMeta, setChannelMeta] = createSignal<Record<string, Record<string, ChannelMeta>>>({});
const channelMetaAt = new Map<string, number>();

export function channelMetaFor(serverId?: string) {
  if (!serverId) return undefined;
  const at = channelMetaAt.get(serverId) ?? 0;
  if (Date.now() - at > 60_000) {
    channelMetaAt.set(serverId, Date.now());
    void refreshChannelMeta(serverId);
  }
  return channelMeta()[serverId];
}

export async function refreshChannelMeta(serverId: string) {
  try {
    const res = await fetch(`/api/social/public/channel-meta/${serverId}`, { cache: "no-store" });
    if (res.ok) {
      const body = (await res.json()) as { channels: Record<string, ChannelMeta> };
      setChannelMeta((all) => ({ ...all, [serverId]: body.channels || {} }));
    }
  } catch {
    // ignore
  }
}

export async function saveChannelMeta(
  token: string | undefined,
  serverId: string,
  channelId: string,
  meta: ChannelMeta,
) {
  const res = await fetch("/api/social/public/channel-meta/set", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, server: serverId, channel: channelId, ...meta }),
  });
  const body = (await res.json().catch(() => ({}))) as { meta?: ChannelMeta; error?: string };
  if (!res.ok) throw new Error(body.error ?? "Couldn't save channel settings");
  setChannelMeta((all) => ({
    ...all,
    [serverId]: { ...(all[serverId] || {}), [channelId]: body.meta ?? meta },
  }));
}

/* ---------- role icons (boost Level 1) ---------- */

export type RoleIconData =
  | { type: "unicode"; unicode: string }
  | { type: "emoji"; emoji: string }
  | { type: "image"; url: string };

export type RoleIconInput =
  | { type: "unicode"; unicode: string }
  | { type: "emoji"; emoji: string }
  | { type: "image"; image: string }
  | null;

const [roleIcons, setRoleIcons] = createSignal<Record<string, Record<string, RoleIconData>>>({});
const roleIconsAt = new Map<string, number>();

/** Role icons of a server (loads them the first time; refetches after a minute) */
export function roleIconsFor(serverId?: string) {
  if (!serverId) return undefined;
  const at = roleIconsAt.get(serverId) ?? 0;
  if (Date.now() - at > 60_000) {
    roleIconsAt.set(serverId, Date.now());
    void refreshRoleIcons(serverId);
  }
  return roleIcons()[serverId];
}

export async function refreshRoleIcons(serverId: string) {
  try {
    const res = await fetch(`/api/social/public/role-icons/${serverId}`, { cache: "no-store" });
    if (res.ok) {
      const body = (await res.json()) as { icons: Record<string, RoleIconData> };
      setRoleIcons((all) => ({ ...all, [serverId]: body.icons || {} }));
    }
  } catch {
    // ignore
  }
}

export async function saveRoleIcon(
  token: string | undefined,
  server: string,
  role: string,
  icon: RoleIconInput,
) {
  const r = await socialCall<{ icons: Record<string, RoleIconData> }>("role-icons/set", token, { server, role, icon });
  setRoleIcons((all) => ({ ...all, [server]: r.icons || {} }));
  return r.icons || {};
}

export const ghostMessage = /^\[Snow Day:([0-5]):([0-9a-f]{32})\]$/;

/** Which special Gangio message a content string is, if any */
export function specialMessageKind(content?: string | null): "gift" | "poll" | "forward" | "sticker" | undefined {
  if (content && ghostMessage.test(content)) return "sticker";
  if (!content || !content.startsWith("gangio:")) return undefined;
  if (GIFT_MESSAGE.test(content)) return "gift";
  if (POLL_MESSAGE.test(content)) return "poll";
  if (FORWARD_MESSAGE.test(content)) return "forward";
  return undefined;
}

/* ---------- activities: "Watching YouTube" while sharing your screen ---------- */

export type ActivityKind = "watching" | "listening" | "playing" | "streaming";
export interface Activity {
  kind: ActivityKind;
  text: string;
  /** when they started (ms since epoch), set by the server */
  since?: number;
}

const ACTIVITY_APPS: [RegExp, ActivityKind, string][] = [
  [/youtube/i, "watching", "YouTube"],
  [/netflix/i, "watching", "Netflix"],
  [/twitch/i, "watching", "Twitch"],
  [/disney\+|disneyplus/i, "watching", "Disney+"],
  [/prime video/i, "watching", "Prime Video"],
  [/crunchyroll/i, "watching", "Crunchyroll"],
  [/hbo max|\bhbo\b/i, "watching", "HBO Max"],
  [/kick\.com|\| kick\b/i, "watching", "Kick"],
  [/spotify/i, "listening", "Spotify"],
  [/soundcloud/i, "listening", "SoundCloud"],
  [/visual studio code/i, "streaming", "VS Code"],
  [/figma/i, "streaming", "Figma"],
];
const BROWSERS = /^(google chrome|chrome|mozilla firefox|firefox|microsoft edge|edge|opera|brave|vivaldi|safari|arc)$/i;

/**
 * Work out what someone is doing from the window they share
 * ("Lofi beats - YouTube - Google Chrome" → Watching YouTube)
 */
export function activityFromTitle(title?: string): Activity | null {
  if (!title) return null;
  const clean = title.trim();
  // plain tab/screen ids from the browser say nothing useful
  if (!clean || /^(screen|window|web-contents-media-stream):/i.test(clean) || /^(entire )?screen( \d+)?$/i.test(clean)) return null;

  for (const [re, kind, name] of ACTIVITY_APPS) if (re.test(clean)) return { kind, text: name };

  // otherwise name the app: the last " - " part of a window title is usually the app
  const parts = clean.split(/\s+[-–—|]\s+/).filter(Boolean);
  let app = parts[parts.length - 1] ?? clean;
  if (BROWSERS.test(app) && parts.length > 1) app = parts[parts.length - 2];
  app = app.slice(0, 40);
  return app ? { kind: "streaming", text: app } : null;
}

const [activities, setActivities] = createSignal<Record<string, Activity>>({});
const [myActivity, setMyActivityLocal] = createSignal<Activity | null>(null);
const watched = new Map<string, number>();
let activityTimer: ReturnType<typeof setInterval> | undefined;

async function refreshActivities() {
  const ids = [...watched.keys()];
  if (!ids.length) return;
  try {
    const res = await fetch("/api/social/public/activity/list", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
    if (res.ok) setActivities(await res.json());
  } catch {
    // keep what we had
  }
}

let activityRefreshQueued = false;

/** Many rows mount at once: fold their requests into one */
function scheduleActivityRefresh() {
  if (activityRefreshQueued) return;
  activityRefreshQueued = true;
  setTimeout(() => {
    activityRefreshQueued = false;
    refreshActivities();
  }, 50);
}

interface LiveEntry {
  at: number;
  status: number;
  body: string;
  pending?: Promise<void>;
}

const liveCache = new LookupCache<LiveEntry>(128);

/** How long an answer stays fresh: "not connected" (404) barely changes */
function liveTtl(status: number) {
  if (status === 404) return 5 * 60_000;
  if (status >= 200 && status < 300) return 20_000;
  return 60_000;
}

/** Who has connected an app: asked once for everyone on screen, kept for five minutes */
const linkedCache = new LookupCache<{ at: number; linked: Promise<boolean> }>(512);
const linkedQueue = new Map<string, Map<string, (linked: boolean) => void>>();

function askLinked(app: string) {
  const waiting = linkedQueue.get(app);
  linkedQueue.delete(app);
  if (!waiting) return;
  const ids = [...waiting.keys()];
  for (let i = 0; i < ids.length; i += 100) {
    const part = ids.slice(i, i + 100);
    fetch(`/api/${app}/linked?ids=${part.join(",")}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then(({ linked }: { linked: string[] }) => part.forEach((id) => waiting.get(id)!(linked.includes(id))))
      // no answer: look each person up, the way it worked before
      .catch(() => part.forEach((id) => waiting.get(id)!(true)));
  }
}

function isLinked(app: string, id: string): Promise<boolean> {
  const key = `${app}/${id}`;
  const known = linkedCache.get(key);
  if (known && Date.now() - known.at < 5 * 60_000) return known.linked;
  const linked = new Promise<boolean>((resolve) => {
    let waiting = linkedQueue.get(app);
    if (!waiting) {
      linkedQueue.set(app, (waiting = new Map()));
      setTimeout(() => askLinked(app), 60);
    }
    waiting.set(id, resolve);
  });
  linkedCache.set(key, { at: Date.now(), linked });
  return linked;
}

const LIVE_URL = /^\/api\/(steam|spotify|anime)\/(?:nowplaying|watching)\/(\w+)$/;

/**
 * fetch() for Steam / Spotify / anime "now playing" lookups.
 * Every profile surface asks for the same people, so answers are shared,
 * requests in flight are joined, and accounts that are not connected are
 * not asked again for five minutes.
 */
export async function liveFetch(url: string): Promise<Response> {
  const [, app, id] = LIVE_URL.exec(url) ?? [];
  if (app && !(await isLinked(app, id))) return new Response(null, { status: 404 });

  let entry = liveCache.get(url);
  if (!entry || entry.pending || Date.now() - entry.at > liveTtl(entry.status)) {
    if (!entry) {
      entry = { at: 0, status: 0, body: "" };
      liveCache.set(url, entry);
    }
    const target = entry;
    if (!target.pending) {
      target.pending = fetch(url)
        .then(async (res) => {
          target.status = res.status;
          target.body = res.ok ? await res.text() : "";
        })
        .catch(() => {
          target.status = 599;
          target.body = "";
        })
        .finally(() => {
          target.at = Date.now();
          target.pending = undefined;
        });
    }
    await target.pending;
  }
  if (entry.status === 599) throw new Error("network");
  const ok = entry.status >= 200 && entry.status < 300;
  return new Response(ok ? entry.body : null, { status: entry.status });
}

/**
 * Activity for a user shown in voice lists; registers interest while used
 */
export function watchActivity(userId: string) {
  watched.set(userId, (watched.get(userId) ?? 0) + 1);
  if (!activityTimer) {
    activityTimer = setInterval(refreshActivities, 20_000);
  }
  scheduleActivityRefresh();
  return () => {
    const n = (watched.get(userId) ?? 1) - 1;
    if (n <= 0) watched.delete(userId);
    else watched.set(userId, n);
    if (!watched.size && activityTimer) {
      clearInterval(activityTimer);
      activityTimer = undefined;
    }
  };
}

/** "12 min", "1 h 5 min": how long ago something started */
export function elapsedSince(since: number, now = Date.now()) {
  const mins = Math.max(1, Math.floor((now - since) / 60000));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export const activityFor = (userId: string, selfId?: string) =>
  userId === selfId ? myActivity() ?? activities()[userId] : activities()[userId];

let myActivityBeat: ReturnType<typeof setInterval> | undefined;

/** Publish (or clear) what we're doing; refreshed every minute while set */
export function setMyActivity(token: string | undefined, activity: Activity | null) {
  const before = myActivity();
  // same thing as before keeps its start time
  if (activity && !activity.since) {
    activity = {
      ...activity,
      since: before && before.text === activity.text && before.kind === activity.kind && before.since ? before.since : Date.now(),
    };
  }
  setMyActivityLocal(activity);
  if (myActivityBeat) clearInterval(myActivityBeat);
  myActivityBeat = undefined;
  const send = () =>
    socialCall("activity/set", token, activity ? { text: activity.text, kind: activity.kind, since: activity.since } : {}).catch(() => {});
  send();
  if (activity) myActivityBeat = setInterval(send, 60_000);
}

/* ---------- stream previews (hover a streamer in the voice list) ---------- */

/** Grab one small JPEG from a video track */
export async function snapshotTrack(track: MediaStreamTrack, width = 384): Promise<string | null> {
  if (track.readyState !== "live") return null;
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = new MediaStream([track]);
  try {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const ready = await Promise.race([
        video.play().then(() => true),
        new Promise<false>(resolve => { timeout = setTimeout(() => resolve(false), 2500); }),
      ]);
      if (!ready) return null;
    } finally { clearTimeout(timeout); }
    if (!video.videoWidth) await new Promise((r) => setTimeout(r, 300));
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) return null;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = Math.round((h / w) * width);
    canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
    // Encode asynchronously so a large capture cannot stall the UI thread.
    const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", .62));
    canvas.width = canvas.height = 0;
    if (!jpeg) return null;
    return new Promise<string | null>(resolve => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.readAsDataURL(jpeg);
    });
  } catch {
    return null;
  } finally {
    video.pause();
    video.srcObject = null;
  }
}

export const setStreamThumb = (token: string | undefined, image: string | null) =>
  socialCall("activity/thumb/set", token, { image }).catch(() => {});

export const fetchStreamThumb = (token: string | undefined, user: string) =>
  socialCall<{ image: string | null; at: number | null }>("activity/thumb/get", token, { user });

/* ---------- quests: daily and weekly, claimed by hand ---------- */

export interface Quest {
  id: string;
  period: "daily" | "weekly";
  coins: number;
  goal: number;
  progress: number;
  done: boolean;
  claimed: boolean;
  ends_at: number;
}

export async function fetchQuests(token: string | undefined): Promise<Quest[]> {
  const res = await fetch("/api/shop/public/quests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data.quests ?? [];
}

export const claimQuest = (token: string | undefined, quest: string) =>
  shopCall("quests/claim", token, { quest }) as Promise<ShopProfile & { quests: Quest[]; coins: number }>;

/** Counts towards the weekly "stream for 15 minutes" quest */
export const pingStreaming = (token: string | undefined) =>
  fetch("/api/shop/public/quests/streaming", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  }).catch(() => {});

/* ---------- privacy preferences ---------- */

export interface PrivacyPrefs {
  share_activity: boolean;
  message_requests: boolean;
  /** Only friends can open a DM with you */
  dms_friends_only: boolean;
  /** Which DMs get checked for spam */
  spam_filter: "all" | "non_friends" | "off";
  /** Who can send you friend requests */
  fr_everyone: boolean;
  fr_friends_of_friends: boolean;
  fr_server_members: boolean;
  /** Who can see your bio and banner */
  profile_visibility: "Everyone" | "Friends" | "Nobody";
  /** Greet you with a server's welcome screen when you join */
  welcome_screens: boolean;
}

/** users.flags bits the API reads for private profiles */
const PROFILE_FRIENDS_ONLY = 1 << 16;
const PROFILE_ONLY_ME = 1 << 17;

/**
 * Whether we only see the limited, private version of this person's profile.
 * "friends": becoming friends would reveal it; "nobody": it's hidden from everyone.
 */
export function privateProfileFor(user: {
  self?: boolean;
  flags?: number;
  relationship?: string;
}): "friends" | "nobody" | undefined {
  if (user.self) return;
  const flags = user.flags ?? 0;
  if (flags & PROFILE_ONLY_ME) return "nobody";
  if (flags & PROFILE_FRIENDS_ONLY && user.relationship !== "Friend") return "friends";
}

export const fetchPrefs = (token: string | undefined) => socialCall<PrivacyPrefs>("prefs/get", token, {});
export type LinkedProfile = { provider: string; name: string; url: string };
export const profileConnections = (token: string | undefined, user: string) =>
  socialCall<{ connections?: LinkedProfile[] }>("profile/connections", token, { user });
export type ProfileGradient = [string, string];
export type ProfileDetails = { theme?: {colors: ProfileGradient | null; enabled:boolean; revision:number} | null; gradient?: ProfileGradient | null; gifts?: number };
export const profileDetails = (token: string | undefined, user: string) =>
  socialCall<ProfileDetails>("profile/details", token, { user });
export const saveGradient = (token: string | undefined, gradient: ProfileGradient | null, revision: number, price: number) =>
  socialCall<ProfileDetails & {balance:number}>("profile/gradient", token, { gradient, revision, price });
export const savePrefs = (token: string | undefined, patch: Partial<PrivacyPrefs>) =>
  socialCall<PrivacyPrefs>("prefs/set", token, patch);

/* ---------- Family Center ---------- */

export interface FamilyUser {
  id: string;
  username: string;
  discriminator: string;
  display_name?: string | null;
  avatar?: string | null;
}

export interface FamilyLink {
  user: FamilyUser;
  status: "pending" | "active";
  since: string;
}

export interface FamilyActivity {
  since: number;
  servers: { id: string; name: string; icon: string | null; at: string }[];
  people: ({ user: FamilyUser; count: number } | { group: string; members: number; count: number })[];
  friends: { user: FamilyUser; at: string }[];
}

export const familyStatus = (token: string | undefined) =>
  socialCall<{ guardians: FamilyLink[]; teens: FamilyLink[] }>("family/status", token, {});
export const familyCode = (token: string | undefined) =>
  socialCall<{ code: string; expires: string }>("family/code", token, {});
export const familyRequest = (token: string | undefined, code: string) =>
  socialCall<{ ok: true; teen: FamilyUser }>("family/request", token, { code });
export const familyRespond = (token: string | undefined, guardian: string, accept: boolean) =>
  socialCall<{ ok: true }>("family/respond", token, { guardian, accept });
export const familyDisconnect = (token: string | undefined, user: string) =>
  socialCall<{ ok: boolean }>("family/disconnect", token, { user });
export const familyActivity = (token: string | undefined, teen?: string) =>
  socialCall<FamilyActivity>("family/activity", token, teen ? { teen } : {});

/* ---------- custom status expiry ---------- */

/** When the custom status clears itself (ms), or null for never */
export const setStatusExpiry = (token: string | undefined, at: number | null, text: string) =>
  socialCall<{ ok: boolean }>("status/expire", token, { at, text });

export const fetchStatusExpiry = (token: string | undefined) =>
  socialCall<{ at: number | null }>("status/expire/get", token, {});

/* ---------- private profile notes ---------- */

export const fetchNote = (token: string | undefined, target: string) =>
  socialCall<{ text: string }>("note/get", token, { target });

export const saveNote = (token: string | undefined, target: string, text: string) =>
  socialCall<{ ok: boolean }>("note/set", token, { target, text });

// ---------- chess in voice channels ----------

export type ChessGame = {
  id: string;
  channel: string;
  white: string | null;
  black: string | null;
  challenger: string;
  opponent: string | null;
  status: "pending" | "active" | "done" | "cancelled";
  fen: string;
  moves: string[];
  result: "1-0" | "0-1" | "1/2-1/2" | null;
  reason: string | null;
  draw_offer: string | null;
  elo_change: { white: number; black: number } | null;
  tournament: string | null;
  round: number | null;
  created_at: string;
  updated_at: string;
};

export type ChessMatch = { a: string; b: string | null; winner: string | null; game: string | null };

export type ChessTournament = {
  id: string;
  channel: string;
  name: string;
  host: string;
  size: number;
  players: string[];
  status: "open" | "running" | "done" | "cancelled";
  rounds: ChessMatch[][];
  winner: string | null;
};

export type ChessStanding = { id: string; elo: number; games: number; wins: number; losses: number; draws: number; name: string; avatar: string | null };
export type ChessMe = { elo: number; games: number; wins: number; losses: number; draws: number; rank: number | null };

type GameRes = { game: ChessGame };
type TourRes = { tournament: ChessTournament };

export const chessList = async (token: string | undefined, channel: string) =>
  (await socialCall<{ games: ChessGame[] }>("chess/list", token, { channel })).games;
export const chessChallenge = async (token: string | undefined, channel: string, opponent: string) =>
  (await socialCall<GameRes>("chess/challenge", token, { channel, opponent })).game;
export const chessAnswer = async (token: string | undefined, game: string, accept: boolean) =>
  (await socialCall<GameRes>("chess/answer", token, { game, accept })).game;
export const chessMove = async (token: string | undefined, game: string, from: string, to: string, promotion?: string) =>
  (await socialCall<GameRes>("chess/move", token, { game, from, to, promotion })).game;
export const chessResign = async (token: string | undefined, game: string) =>
  (await socialCall<GameRes>("chess/resign", token, { game })).game;
/** Offer a draw (accept undefined), accept the other player's offer (true) or turn it down (false) */
export const chessDraw = async (token: string | undefined, game: string, accept?: boolean) =>
  (await socialCall<GameRes>("chess/draw", token, { game, accept })).game;
export const chessLeaderboard = (token: string | undefined, server?: string) =>
  socialCall<{ top: ChessStanding[]; me: ChessMe }>("chess/leaderboard", token, { server });
export const chessRatings = async (token: string | undefined, users: string[]) =>
  (await socialCall<{ ratings: Record<string, number> }>("chess/ratings", token, { users })).ratings;
export const chessTournaments = async (token: string | undefined, channel: string) =>
  (await socialCall<{ tournaments: ChessTournament[] }>("chess/tournament/list", token, { channel })).tournaments;
export const chessTournamentCreate = async (token: string | undefined, channel: string, name: string, size: number) =>
  (await socialCall<TourRes>("chess/tournament/create", token, { channel, name, size })).tournament;
export const chessTournamentJoin = async (token: string | undefined, tournament: string, leave = false) =>
  (await socialCall<TourRes>("chess/tournament/join", token, { tournament, leave })).tournament;
export const chessTournamentStart = async (token: string | undefined, tournament: string) =>
  (await socialCall<TourRes>("chess/tournament/start", token, { tournament })).tournament;
export const chessTournamentCancel = async (token: string | undefined, tournament: string) =>
  (await socialCall<TourRes>("chess/tournament/cancel", token, { tournament })).tournament;

export interface HealthCase {
  _id: string;
  level: number;
  category: string;
  reason: string;
  restrictions: string[];
  createdAt: string;
  updatedAt: string;
  expiresAt?: string;
  closedAt?: string;
  outcome?: string;
  appeal?: {state: string; response?: string};
}

export const healthHistory = (token: string, latest = false) =>
  socialCall<{ history: HealthCase[] }>("health", token, { latest });
export const appealHealth = (token: string | undefined, caseId: string, text: string) =>
  socialCall("health/appeal", token, { caseId, text });
