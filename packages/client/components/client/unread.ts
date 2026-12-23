import { createSignal, untrack } from "solid-js";
import { createStore } from "solid-js/store";

import type { Channel, Client, Message, Server } from "stoat.js";

import { isRequestChannel } from "@revolt/common/lib/messageRequests";
import type { State } from "@revolt/state";

/**
 * How many new messages there are, for the server list, the inbox, the tab
 * and the taskbar.
 *
 * The client library only knows *whether* a channel is unread. The number
 * comes from the server once and is kept up to date with the messages that
 * arrive while Gangio is open. Every number belongs to one "last read"
 * position, so it stops counting by itself as soon as the channel is read,
 * here or on another device.
 */
type Entry = { read: string; n: number };

const [entries, setEntries] = createStore<Record<string, Entry>>({});

/** The server stops counting here; everything above shows as 99+ */
const CAP = 100;

const lastRead = (client: Client, id: string) =>
  client.channelUnreads.get(id)?.lastMessageId ?? "";

/** "7", or "99+" */
export const countLabel = (n: number) => (n > 99 ? "99+" : String(n));

/** New messages in a channel; 0 when it is read or only our own are new */
export function channelCount(client: Client, channel: Channel): number {
  if (!channel.unread) return 0;
  const entry = entries[channel.id];
  const counted = entry && entry.read === lastRead(client, channel.id) ? entry.n : 0;
  return Math.max(counted, channel.mentions?.size ?? 0);
}

/** New messages in a server, without anything that is muted or switched off */
export function serverCount(client: Client, state: State, server: Server): number {
  let total = 0;
  const n = state.notifications;
  const muted = n.isMuted(server);
  for (const channel of server.channels) {
    const mentions = channel.mentions?.size ?? 0;
    total +=
      muted || n.isMuted(channel) || n.computeForChannel(channel) === "none"
        ? mentions
        : channelCount(client, channel);
  }
  return total;
}

/**
 * What should reach someone wherever they are: direct messages, mentions and
 * servers set to all messages.
 * - `listed`: the inbox has something to show
 * - `quiet`: there are also new messages that don't notify
 */
export function inboxCount(client: Client, state: State) {
  let count = 0;
  let listed = false;
  let quiet = false;
  const n = state.notifications;
  for (const channel of client.channels.toList()) {
    const mentions = channel.mentions?.size ?? 0;
    if (n.isMuted(channel) || !channel.unread) {
      count += mentions;
      continue;
    }
    const level = n.computeForChannel(channel);
    if (level === "all") listed = true;
    if (level === "all" && !isRequestChannel(channel.id)) {
      count += channelCount(client, channel);
    } else {
      count += mentions;
      if (level !== "none" && channelCount(client, channel)) quiet = true;
    }
  }
  return { count, listed: listed || count > 0, quiet };
}

/**
 * Keep the numbers up to date for as long as this client is used
 * @returns Stop
 */
export function trackUnread(client: Client, token: () => string | undefined) {
  let stopped = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  // messages that arrive while the server is still counting
  const during = new Set<{ channel: string; id: string }[]>();

  const add = (channel: string) => {
    const read = lastRead(client, channel);
    const entry = entries[channel];
    setEntries(channel, {
      read,
      n: entry?.read === read ? Math.min(entry.n + 1, CAP) : 1,
    });
  };

  async function load(ids: string[], attempt = 0) {
    const session = token();
    if (!ids.length || !session || stopped) return;
    const live: { channel: string; id: string }[] = [];
    during.add(live);
    try {
      const res = await fetch("/api/social/public/unread-counts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: session, ids: ids.slice(0, 500) }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const { counts } = (await res.json()) as {
        counts: Record<string, { n: number; read: string; newest: string }>;
      };
      if (stopped) return;
      for (const [id, { n, read, newest }] of Object.entries(counts)) {
        const missed = live.filter((m) => m.channel === id && m.id > newest).length;
        setEntries(id, { read, n: Math.min(n + missed, CAP) });
      }
    } catch {
      // the dots still work without numbers; try again a few times
      if (!stopped && attempt < 3) {
        clearTimeout(retry);
        retry = setTimeout(() => void load(ids, attempt + 1), 5_000 * 3 ** attempt);
      }
    } finally {
      during.delete(live);
    }
  }

  // (untracked: called from an effect, it must not run again on every message)
  const loadAll = () =>
    untrack(
      () => void load(client.channels.toList().filter((c) => c.unread).map((c) => c.id)),
    );

  const onMessage = (message: Message) => {
    if (message.author?.self || message.author?.relationship === "Blocked") return;
    for (const live of during) live.push({ channel: message.channelId, id: message.id });
    add(message.channelId);
  };

  // "Mark as unread" moves the last read message back: only the server knows
  // how many that makes
  const onAck = (channel: Channel) => {
    if (channel.unread && entries[channel.id]?.read !== lastRead(client, channel.id)) {
      void load([channel.id]);
    }
  };

  if (untrack(client.ready)) loadAll();
  client.on("ready", loadAll);
  client.on("messageCreate", onMessage);
  client.on("channelAcknowledged", onAck);

  return () => {
    stopped = true;
    clearTimeout(retry);
    client.removeListener("ready", loadAll);
    client.removeListener("messageCreate", onMessage);
    client.removeListener("channelAcknowledged", onAck);
  };
}

/** What the tab and the taskbar show: a number, -1 for just a dot, 0 for nothing */
const [appBadge, setAppBadge] = createSignal(0);
export { appBadge };

const ICONS = 'link[rel="icon"], link[rel="shortcut icon"]';
let original: { link: HTMLLinkElement; href: string }[] | undefined;
let picture: Promise<HTMLImageElement> | undefined;

/** Put the number on the tab's icon */
async function paintFavicon(count: number) {
  original ??= [...document.querySelectorAll<HTMLLinkElement>(ICONS)].map((link) => ({
    link,
    href: link.href,
  }));
  if (!count) {
    for (const { link, href } of original) link.href = href;
    return;
  }

  picture ??= new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = "/gangio-icon.png";
  });
  const img = await picture.catch(() => (picture = undefined));
  // something newer came in while the picture was loading
  if (!img || appBadge() !== count) return;

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(img, 0, 0, 64, 64);

  const text = count < 0 ? "" : count > 9 ? "9+" : String(count);
  const size = text ? 40 : 26;
  const from = 64 - size;
  const middle = 64 - size / 2;
  const corner = text ? 12 : size / 2;
  // a gap around the badge, so it stands out on any tab colour
  ctx.globalCompositeOperation = "destination-out";
  ctx.beginPath();
  ctx.roundRect(from - 4, from - 4, size + 8, size + 8, corner + 4);
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#e5484d";
  ctx.beginPath();
  ctx.roundRect(from, from, size, size, corner);
  ctx.fill();
  if (text) {
    ctx.fillStyle = "#fff";
    ctx.font = `800 ${text.length > 1 ? 24 : 31}px system-ui, "Segoe UI", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, middle, middle + 2);
  }
  const href = canvas.toDataURL("image/png");
  for (const { link } of original) link.href = href;
}

/** Show the number outside the page: taskbar, dock, home screen and tab icon */
export function showAppBadge(count: number) {
  setAppBadge(count);
  if (window.native) {
    // (missing in very old desktop versions)
    window.native.setBadgeCount?.(count);
    return;
  }
  void paintFavicon(count);
  const nav = navigator as Navigator & {
    setAppBadge?: (n?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  const done = count
    ? nav.setAppBadge?.(count > 0 ? count : undefined)
    : nav.clearAppBadge?.();
  done?.catch(() => {});
}
