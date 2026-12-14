import { createSignal } from "solid-js";

/**
 * Spotlight: follow one person in a busy channel. Everyone else's messages
 * fade back, while theirs and replies to them stay lit.
 */
export type Spotlight = { channelId: string; userId: string; name: string };

const [spotlight, setSpotlight] = createSignal<Spotlight>();

export { spotlight, setSpotlight };

/** Whether a message should fade back under the current spotlight */
export function dimmedBySpotlight(
  message: { channelId: string; authorId?: string; mentionIds?: string[]; replyIds?: string[] },
  authorOf: (messageId: string) => string | undefined,
) {
  const s = spotlight();
  if (!s || s.channelId !== message.channelId) return false;
  if (message.authorId === s.userId) return false;
  if (message.mentionIds?.includes(s.userId)) return false;
  // replies to them stay lit too
  return !(message.replyIds ?? []).some((id) => authorOf(id) === s.userId);
}
