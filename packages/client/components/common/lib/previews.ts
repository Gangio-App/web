import type { Message, MessageEmbed } from "stoat.js";

/** Where a link preview leads; what a bot wrote itself has no such link */
const linkOf = (embed: MessageEmbed) => {
  const e = embed as { originalUrl?: string; url?: string };
  return embed.type === "Text" || embed.type === "None" ? undefined : (e.originalUrl ?? e.url);
};

/** Your own messages anywhere, and everyone's where you manage messages */
export const canRemovePreviews = (message: Message) =>
  !!message.embeds?.some(linkOf) &&
  (message.author?.self
    ? message.channel?.type === "SavedMessages" || !!message.channel?.havePermission("SendMessage")
    : !!message.server && !!message.channel?.havePermission("ManageMessages"));

/** Take one link preview off a message for everyone, or all of them */
export async function removePreviews(token: string | undefined, message: Message, one?: MessageEmbed): Promise<boolean> {
  const res = await fetch("/api/social/public/thread/suppress", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      token,
      channel: message.channelId,
      message: message.id,
      ...(one && { index: message.embeds?.indexOf(one), url: linkOf(one) }),
    }),
  }).catch(() => undefined);
  return !!res?.ok;
}
