import { createSignal } from "solid-js";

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
  type: "frame";
  image: string;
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
export const shopEquip = (token: string | undefined, item: string | null) =>
  shopCall("equip", token, { item });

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

// ---------- Name effects ----------

export type NameEffect = "red-glow";

/** Users with a special name style (ready to become a Gang Shop item later) */
const NAME_EFFECTS: Record<string, NameEffect> = {
  "01M9AKM382N48MKYQNZJJ2X3VF": "red-glow", // korybantes
};

/**
 * Name effect for a user, if any
 * @param userId User ID
 */
export const nameEffectFor = (userId?: string): NameEffect | undefined =>
  userId ? NAME_EFFECTS[userId] : undefined;
