import type { Channel, Message } from "stoat.js";

export const INITIAL_FETCH_LIMIT = 30;
const MAX_PENDING = 2;
const MAX_RECENT = 16;
const TTL = 15_000;

type Entry = {
  channel: Channel;
  expires: number;
  result: Promise<Message[] | undefined>;
};

export function canWarm(channel: Channel) {
  return !channel.mature && !channel.server?.mature &&
    (channel.type === "DirectMessage" || channel.type === "Group" ||
      (channel.type === "TextChannel" && !channel.isVoice &&
        channel.havePermission("ViewChannel", "ReadMessageHistory")));
}

// One instance per client session. Never write chat content to persistent storage.
export class RecentHistory {
  private entries = new Map<string, Entry>();
  private pending = 0;

  invalidate(id: string) {
    this.entries.delete(id);
  }

  clear() {
    this.entries.clear();
  }

  private current(channel: Channel) {
    const entry = this.entries.get(channel.id);
    if (!entry) return;
    if (entry.channel === channel && entry.expires > Date.now() && canWarm(channel)) {
      return entry;
    }
    this.invalidate(channel.id);
  }

  warm(channel: Channel) {
    if (this.pending >= MAX_PENDING || !canWarm(channel) || this.current(channel)) return;
    if (this.entries.size >= MAX_RECENT) {
      this.entries.delete(this.entries.keys().next().value!);
    }
    this.pending++;
    const entry: Entry = {
      channel,
      expires: Date.now() + TTL,
      result: channel.fetchMessagesWithUsers({ limit: INITIAL_FETCH_LIMIT })
        .then(({ messages }) => messages, () => undefined)
        .finally(() => { this.pending--; }),
    };
    this.entries.set(channel.id, entry);
  }

  async load(channel: Channel, nearby?: string) {
    const entry = nearby ? undefined : this.current(channel);
    if (entry) {
      const messages = await entry.result;
      // A reconnect, deletion, or incoming message can invalidate a pending request.
      if (messages && this.current(channel) === entry) {
        this.invalidate(channel.id);
        return messages;
      }
    }
    return (await channel.fetchMessagesWithUsers({ limit: INITIAL_FETCH_LIMIT, nearby })).messages;
  }
}
