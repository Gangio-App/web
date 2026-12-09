import type { Client } from "stoat.js";

/**
 * @everyone / @online mentions we've seen, kept on this device until read.
 * The client library only rebuilds direct mentions from the server after a
 * reload, so without this the red badge on the server icon would vanish.
 */
const KEY = "gangio:mass_mentions";
type Store = Record<string, string[]>;

function load(): Store {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

function save(store: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // storage full or blocked: the badge just won't survive a reload
  }
}

export function rememberMassMention(channelId: string, messageId: string) {
  const store = load();
  const list = store[channelId] ?? [];
  if (!list.includes(messageId)) list.push(messageId);
  store[channelId] = list.slice(-50);
  save(store);
}

/**
 * Put unread @everyone mentions back after a reload; forget read ones
 */
export function restoreMassMentions(client: Client) {
  const store = load();
  const next: Store = {};

  for (const [channelId, ids] of Object.entries(store)) {
    const channel = client.channels.get(channelId);
    if (!channel) continue;

    // message ids sort by time, so anything after the last read one is unread
    const lastRead = client.channelUnreads.get(channelId)?.lastMessageId ?? "";
    const unread = ids.filter((id) => id > lastRead);
    if (!unread.length) continue;

    const set = client.channelUnreads.for(channel).messageMentionIds;
    for (const id of unread) set.add(id);
    next[channelId] = unread;
  }

  save(next);
}
