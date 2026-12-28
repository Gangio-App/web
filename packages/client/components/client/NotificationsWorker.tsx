import { BOOST_MESSAGE } from "@revolt/common/lib/gangio";
import { isThread } from "@revolt/common/lib/threads";
import { createEffect, onCleanup, onMount } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import {
  ChannelEditSystemMessage,
  ChannelOwnershipChangeSystemMessage,
  ChannelRenamedSystemMessage,
  Message,
  MessagePinnedSystemMessage,
  TextSystemMessage,
  UserModeratedSystemMessage,
  UserSystemMessage,
} from "stoat.js";

import { useNavigate, useSmartParams } from "@revolt/routing";
import { useState } from "@revolt/state";

import { useClient } from ".";
import { inboxCount, showAppBadge, trackUnread } from "./unread";
import { playSound } from "../common/lib/sounds";
import { specialMessageKind } from "../common/lib/gangio";
import { rememberMassMention, restoreMassMentions } from "../common/lib/massMentions";
import { unreadOfficialMessages } from "../common/lib/gangio";
import { setMentionSelf } from "../common/lib/mentionFix";
import {
  isAcceptedChannel,
  isRequestChannel,
  messageRequestsEnabled,
  refreshMessageRequests,
  startMessageRequests,
} from "../common/lib/messageRequests";

function readBool(key: string, fallback: boolean) {
  if (typeof localStorage === "undefined") return fallback;
  const raw = localStorage.getItem(key);
  if (raw === null) return fallback;
  if (raw === "1") return true;
  if (raw === "0") return false;
  return fallback;
}

function notifyEnabled(key: string) {
  return readBool(key, false);
}

/** Blink the tab title while the page is in the background */
let flashTimer: ReturnType<typeof setInterval> | undefined;
function flashTitle(text: string) {
  if (typeof document === "undefined" || document.hasFocus() || flashTimer) return;
  if (!readBool("notify_flash", true)) return;
  const flash = `● ${text}`;
  let original = document.title;
  let on = false;
  flashTimer = setInterval(() => {
    // the title keeps changing underneath (the number of new messages)
    if (document.title !== flash) original = document.title;
    on = !on;
    document.title = on ? flash : original;
  }, 1000);
  window.addEventListener(
    "focus",
    () => {
      clearInterval(flashTimer);
      flashTimer = undefined;
      if (document.title === flash) document.title = original;
    },
    { once: true },
  );
}

/**
 * Process and display desktop notifications
 */
export function NotificationsWorker() {
  const state = useState();
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const params = useSmartParams();

  /**
   * Handle incoming messages
   * @param message Message
   */
  function onMessage(message: Message) {
    const us = client().user!;
    setMentionSelf(us.id);

    const prefs = state.notifications.alerts(message.server?.id);
    const mentioned = message.mentionIds?.includes(us.id) ||
      (!prefs.roles && message.roleMentions?.some(role => role.assigned)) ||
      (!prefs.mass && !!(message.flags & ((1 << 2) | (1 << 3))));
    if (message.author?.self) void playSound("message_sent");
    if (message.author?.relationship === "Blocked" || state.notifications.isMuted(message.channel)) return;

    // @everyone / @online: the client library only counts direct mentions,
    // so put these in the inbox's mentions ourselves
    if (
      mentioned &&
      !message.author?.self &&
      !message.mentionIds?.includes(us.id) &&
      message.channel &&
      !(params().channelId === message.channelId && document.hasFocus())
    ) {
      client().channelUnreads.for(message.channel).messageMentionIds.add(message.id);
      rememberMassMention(message.channelId, message.id);
    }

    // Ignore if we are currently looking at the channel
    if (params().channelId === message.channelId && document.hasFocus()) return;

    // Ignore our own messages
    if (message.author?.self) return;

    // Ignore blocked users
    if (message.author?.relationship === "Blocked") return;

    // Ignore muted channels
    if (state.notifications.isMuted(message.channel)) return;

    // DMs from people who aren't friends go to Message requests quietly
    if (
      message.channel?.type === "DirectMessage" &&
      message.author?.relationship !== "Friend" &&
      !message.author?.bot &&
      !isAcceptedChannel(message.channelId)
    ) {
      refreshMessageRequests();
      if (messageRequestsEnabled() || isRequestChannel(message.channelId)) return;
    }

    // Check channel notification settings
    switch (state.notifications.computeForChannel(message.channel!)) {
      case "none":
        return; // ignore if muted/none
      case "mention":
        if (!mentioned) return; // ignore if not mentioned
    }

    // DMs and groups can be switched off as a whole
    if (
      (message.channel?.type === "DirectMessage" || (message.channel?.type === "Group" && !isThread(message.channel))) &&
      !readBool("notify_dms", true)
    )
      return;

    if (!prefs.silent && us.status?.presence !== "Busy") void playSound("message_received");

    // Ignore if we're busy or focused
    if (
      us.status?.presence === "Busy" ||
      (us.status?.presence === "Focus" && !mentioned)
    )
      return;

    // Generate the title
    let title;
    switch (message.channel!.type) {
      case "SavedMessages":
        return;
      case "DirectMessage":
        title = `@${message.username}`;
        break;
      case "Group":
        if (isThread(message.channel)) {
          title = `@${message.username} (${message.channel?.name})`;
        } else if (message.author?.id === "00000000000000000000000000") {
          title = message.channel?.name;
        } else {
          title = `@${message.username} - ${message.channel?.name}`;
        }
        break;
      case "TextChannel":
        title = `@${message.username} (#${message.channel?.name}, ${message.channel?.server?.name})`;
        break;
    }

    // Find image if applicable
    const image = message.attachments?.find(
      (x) => x.metadata.type === "Image",
    )?.previewUrl;

    // Find body/icon
    let body, icon;
    if (message.content) {
      const kind = specialMessageKind(message.content);
      body =
        kind === "sticker" ? t`Stickers` : kind === "gift"
          ? t`🎁 Sent a gift`
          : kind === "poll"
            ? t`📊 Started a poll`
            : kind === "forward"
              ? t`↪ Forwarded a message`
              : message.contentPlain;
      icon = message.avatarURL;
    } else if (message.systemMessage) {
      switch (message.systemMessage.type) {
        case "text": {
          const content = (message.systemMessage as TextSystemMessage).content;
          const boost = content.match(BOOST_MESSAGE);
          if (boost) {
            const name = client().users.get(boost[1])?.displayName ?? t`Someone`;
            body = t`${name} just boosted the server!`;
          } else {
            body = content;
          }
          break;
        }
        case "user_added":
          body = t`${(message.systemMessage as UserModeratedSystemMessage).user?.username} was added by ${(message.systemMessage as UserModeratedSystemMessage).by?.username}`;
          icon = (message.systemMessage as UserModeratedSystemMessage).user
            ?.avatarURL;
          break;
        case "user_remove":
          body = t`${(message.systemMessage as UserModeratedSystemMessage).user?.username} was removed by ${(message.systemMessage as UserModeratedSystemMessage).by?.username}`;
          icon = (message.systemMessage as UserModeratedSystemMessage).user
            ?.avatarURL;
          break;
        case "user_joined":
          body = t`${(message.systemMessage as UserSystemMessage).user?.username} joined`;
          icon = (message.systemMessage as UserSystemMessage).user?.avatarURL;
          break;
        case "user_left":
          body = t`${(message.systemMessage as UserSystemMessage).user?.username} left`;
          icon = (message.systemMessage as UserSystemMessage).user?.avatarURL;
          break;
        case "user_kicked":
          body = t`${(message.systemMessage as UserSystemMessage).user?.username} was kicked`;
          icon = (message.systemMessage as UserSystemMessage).user?.avatarURL;
          break;
        case "user_banned":
          body = t`${(message.systemMessage as UserSystemMessage).user?.username} was banned`;
          icon = (message.systemMessage as UserSystemMessage).user?.avatarURL;
          break;
        case "channel_renamed":
          body = t`${(message.systemMessage as ChannelRenamedSystemMessage).by?.username} renamed the channel`;
          icon = (message.systemMessage as ChannelRenamedSystemMessage).by
            ?.avatarURL;
          break;
        case "channel_description_changed":
          body = t`${(message.systemMessage as ChannelEditSystemMessage).by?.username} changed the channel description`;
          icon = (message.systemMessage as ChannelEditSystemMessage).by
            ?.avatarURL;
          break;
        case "channel_icon_changed":
          body = t`${(message.systemMessage as ChannelEditSystemMessage).by?.username} changed the channel icon`;
          icon = (message.systemMessage as ChannelEditSystemMessage).by
            ?.avatarURL;
          break;
        case "channel_ownership_changed":
          body = t`${(message.systemMessage as ChannelOwnershipChangeSystemMessage).from?.username} made ${(message.systemMessage as ChannelOwnershipChangeSystemMessage).to?.username} the new group owner`;
          icon = (message.systemMessage as ChannelOwnershipChangeSystemMessage)
            .from?.avatarURL;
          break;
        case "message_pinned":
          body = t`${(message.systemMessage as MessagePinnedSystemMessage).by?.username} pinned a message`;
          icon = (message.systemMessage as MessagePinnedSystemMessage).by
            ?.avatarURL;
          break;
        case "message_unpinned":
          body = t`${(message.systemMessage as MessagePinnedSystemMessage).by?.username} unpinned a message`;
          icon = (message.systemMessage as MessagePinnedSystemMessage).by
            ?.avatarURL;
          break;
      }
    } else if (message.attachments?.length) {
      body = t`Sent ${message.attachments!.length} attachments`;
    }

    flashTitle(t`New message`);

    // Don't continue if we don't have notification permissions
    if (Notification.permission !== "granted") return;

    const preview = readBool("notify_preview", true);
    const notification = new Notification(title!, {
      icon,
      // @ts-expect-error this does exist on some platforms
      image: preview ? image : undefined,
      body: preview ? body : t`New message`,
      timestamp: message.createdAt,
      tag: message.channelId,
      badge: "/assets/web/android-chrome-512x512.png",
      silent: true,
    });

    notification.addEventListener("click", () => {
      if (window.native) {
        window.native.maximise();
      } else {
        window.focus();
      }
      navigate(message.path);
    });
  }

  // bring back unread @everyone badges after a reload
  createEffect(() => {
    const c = client();
    const restore = () => {
      setMentionSelf(c.user?.id);
      restoreMassMentions(c);
      startMessageRequests(state.auth.getSession()?.token);
    };
    if (c.ready()) restore();
    c.addListener("ready", restore);
    onCleanup(() => c.removeListener("ready", restore));
  });

  // count new messages, and show them on the tab and the taskbar too
  createEffect(() => {
    onCleanup(trackUnread(client(), () => state.auth.getSession()?.token));
  });

  createEffect(() => {
    const { count, quiet } = inboxCount(client(), state);
    const total = count + unreadOfficialMessages().length;
    const badge = total || (quiet ? -1 : 0);
    // a message in the channel you are looking at is read right away: wait a
    // moment, so that doesn't blink
    const timer = setTimeout(() => showAppBadge(badge), 200);
    onCleanup(() => clearTimeout(timer));
  });
  onCleanup(() => showAppBadge(0));

  createEffect(() => {
    client().addListener("messageCreate", onMessage);
    onCleanup(() => client().removeListener("messageCreate", onMessage));
  });

  function onReaction(message: Message, userId: string, emoji: string) {
    if (!notifyEnabled("notify_reactions_to_my_messages")) return;
    if (Notification.permission !== "granted") return;

    const us = client().user;
    if (!us) return;

    if (message.author?.id !== us.id) return;
    if (userId === us.id) return;

    const reactor = client().users.get(userId);
    const title = t`${reactor?.username ?? "Someone"} reacted to your message`;
    const body = message.contentPlain?.slice(0, 120) ?? "";

    const notification = new Notification(title, {
      icon: reactor?.avatarURL,
      body: body.length ? `${emoji}  ${body}` : `${emoji}`,
      tag: `reaction:${message.id}`,
      badge: "/assets/web/android-chrome-512x512.png",
      silent: true,
    });

    notification.addEventListener("click", () => {
      if (window.native) {
        window.native.maximise();
      } else {
        window.focus();
      }
      navigate(message.path);
    });
  }

  /** Small notification for people events (friend requests, friends online) */
  function personNotice(key: string, title: string, user: any, path: string) {
    flashTitle(title);
    if (Notification.permission !== "granted") return;
    const notification = new Notification(title, {
      icon: user.avatarURL,
      tag: `user:${user.id}:${key}`,
      badge: "/assets/web/android-chrome-512x512.png",
      silent: true,
    });
    notification.addEventListener("click", () => {
      if (window.native) window.native.maximise();
      else window.focus();
      navigate(path);
    });
  }

  function onUserUpdate(user: any, previousUser: any) {
    if (!user || !previousUser) return;

    if (
      user.relationship === "Incoming" &&
      previousUser.relationship !== "Incoming" &&
      readBool("notify_friend_requests", true)
    ) {
      personNotice("friend_request", t`${user.displayName ?? user.username} sent you a friend request`, user, "/friends");
    }

    if (
      user.relationship === "Friend" &&
      user.online &&
      previousUser.online === false &&
      notifyEnabled("notify_friend_online")
    ) {
      personNotice("online", t`${user.displayName ?? user.username} is online`, user, "/friends");
    }

    if (!notifyEnabled("notify_friends_profile_updates")) return;
    if (Notification.permission !== "granted") return;
    if (user.relationship !== "Friend") return;

    const changed =
      user.username !== previousUser.username ||
      user.avatar?.id !== previousUser.avatar?.id ||
      user.status?.text !== previousUser.status?.text;

    if (!changed) return;

    const title = t`${user.username} updated their profile`;
    const notification = new Notification(title, {
      icon: user.avatarURL,
      tag: `user:${user.id}:profile_update`,
      badge: "/assets/web/android-chrome-512x512.png",
      silent: true,
    });

    notification.addEventListener("click", () => {
      if (window.native) {
        window.native.maximise();
      } else {
        window.focus();
      }
    });
  }

  createEffect(() => {
    const c = client();
    c.addListener("messageReactionAdd", onReaction as never);
    c.addListener("userUpdate", onUserUpdate as never);
    onCleanup(() => {
      c.removeListener("messageReactionAdd", onReaction as never);
      c.removeListener("userUpdate", onUserUpdate as never);
    });
  });

  /**
   * Handle page click to request notifications
   */
  function tryRequest() {
    document.removeEventListener("click", tryRequest);

    if (!localStorage.getItem("denied-notifications")) {
      Notification.requestPermission().then(
        (permission) =>
          permission === "denied" &&
          localStorage.setItem("denied-notifications", "1"),
      );
    }
  }

  onMount(() => {
    // don't bother mounting if denied before
    if (!localStorage.getItem("denied-notifications")) {
      document.addEventListener("click", tryRequest);
    }
  });

  onCleanup(() => document.removeEventListener("click", tryRequest));

  return null;
}
