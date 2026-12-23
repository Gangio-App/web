import { batch } from "solid-js";

import type { ChannelUnread as APIChannelUnread } from "stoat-api";

import { ChannelUnread } from "../classes/ChannelUnread.js";
import { Channel } from "../classes/index.js";
import type { HydratedChannelUnread } from "../hydration/channelUnread.js";

import { ClassCollection } from "./Collection.js";

/**
 * Collection of Channel Unreads
 */
export class ChannelUnreadCollection extends ClassCollection<
  ChannelUnread,
  HydratedChannelUnread
> {
  /**
   * Load unread information from server
   */
  async sync(): Promise<void> {
    const unreads = await this.client.api.get("/sync/unreads");
    batch(() => {
      for (const unread of unreads) {
        const id = unread._id.channel;
        if (!this.has(id)) {
          this.getOrCreate(id, unread);
          continue;
        }

        // reconnected: take over what was read elsewhere in the meantime,
        // but keep anything read here that the server hasn't heard of yet
        if (unread.last_id) this.markRead(id, unread.last_id);
        const { lastMessageId = "", messageMentionIds } = this.get(id)!;
        for (const mention of unread.mentions ?? []) {
          if (mention > lastMessageId) messageMentionIds.add(mention);
        }
      }

      // read here moments ago, but the server hasn't saved it (or never got it)
      const recent = this.client.options.readMemory?.load() ?? {};
      for (const [id, messageId] of Object.entries(recent)) {
        const channel = this.client.channels.get(id);
        if (!channel || (this.get(id)?.lastMessageId ?? "") >= messageId) {
          continue;
        }
        this.markRead(id, messageId);
        void this.client.api
          .put(`/channels/${id}/ack/${messageId as ""}`)
          .catch(() => {});
      }
    });
  }

  /**
   * Everything up to this message was read, here or on another device.
   * Never moves backwards: a late answer can't bring read messages back.
   * @param id Channel ID
   * @param messageId Last read message
   */
  markRead(id: string, messageId: string): void {
    const unread = this.get(id);
    if (!unread) {
      this.getOrCreate(id, {
        _id: { channel: id, user: this.client.user!.id },
        last_id: messageId,
        mentions: [],
      });
      return;
    }

    batch(() => {
      if ((unread.lastMessageId ?? "") < messageId) {
        this.updateUnderlyingObject(id, "lastMessageId", messageId);
      }
      for (const mention of [...unread.messageMentionIds]) {
        if (mention <= messageId) unread.messageMentionIds.delete(mention);
      }
    });
  }

  /**
   * Clear all unread data
   */
  reset(): void {
    this.updateUnderlyingObject({});
  }

  /**
   * Get or create
   * @param id Id
   * @param data Data
   */
  getOrCreate(id: string, data: APIChannelUnread): ChannelUnread {
    if (this.has(id)) {
      return this.get(id)!;
    } else {
      const instance = new ChannelUnread(this, id);
      this.create(id, "channelUnread", instance, this.client, data);
      return instance;
    }
  }

  /**
   * Get channel unread data for a specific Channel
   * @param channel Channel
   * @returns Unread
   */
  for(channel: Channel): ChannelUnread {
    return this.getOrCreate(channel.id, {
      _id: {
        channel: channel.id,
        user: this.client.user!.id,
      },
      last_id: null,
      mentions: [],
    });
  }
}
