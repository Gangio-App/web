import { Message } from "stoat.js";

/**
 * The server stores mass mentions as bit positions (@everyone = 1 << 2,
 * @online = 1 << 3), but the client library compares the raw numbers 2 and 3,
 * so @everyone and @online never counted as mentions. Replace that check.
 */
const MENTIONS_EVERYONE = 1 << 2;
const MENTIONS_ONLINE = 1 << 3;

let selfId: string | undefined;

/** Tell the check who we are (called once the client is ready) */
export function setMentionSelf(id: string | undefined) {
  selfId = id;
}

Object.defineProperty(Message.prototype, "mentioned", {
  configurable: true,
  get(this: Message) {
    const flags = Number(this.flags ?? 0);
    return (
      !!(flags & MENTIONS_EVERYONE) ||
      !!(flags & MENTIONS_ONLINE) ||
      (!!selfId && !!this.mentionIds?.includes(selfId)) ||
      !!this.roleMentions?.some((role) => role.assigned)
    );
  },
});
