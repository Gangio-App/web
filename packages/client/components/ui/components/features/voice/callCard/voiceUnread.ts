import type { Channel } from "stoat.js";
import type { useClient } from "@revolt/client";

// Offline history may be incomplete. Never show fewer than the known mentions.
export function voiceUnread(client: ReturnType<typeof useClient>, channel: Channel) {
  if (!channel.unread || !channel.havePermission("ViewChannel")) return 0;
  const from = client().channelUnreads.get(channel.id)?.lastMessageId ?? "0";
  const self = client().user?.id;
  const loaded = client().messages.filter(
    (m) => m.channelId === channel.id && m.id > from && m.authorId !== self,
  );
  return Math.max(1, loaded.length, channel.mentions?.size ?? 0);
}
