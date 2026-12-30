import { budget, resourceMode } from "@revolt/common/lib/resourceMode";
import {
  type JSX,
  createContext,
  createEffect,
  on,
  onCleanup,
  onMount,
  useContext,
} from "solid-js";

import { Channel, Client, Message } from "stoat.js";

import { useClientLifecycle } from "@revolt/client";
import { State } from "@revolt/client/Controller";

import { RecentHistory } from "./RecentHistory";

type ChannelState = {
  messages: Message[];
  atStart: boolean;
  atEnd: boolean;
  scrollTop?: number;
};

const CacheContext = createContext<{
  manage(channel: Channel, state: ChannelState): void;
  unmanage(channel: Channel): ChannelState | void;
  preload(channel: Channel): void;
  load(channel: Channel, nearby?: string): Promise<Message[]>;
}>();

/**
 * Session-scoped message and channel state cache
 */
export function MessageCache(props: { client: Client; children: JSX.Element }) {
  const lifecycle = useClientLifecycle();
  const cache = new Map<string, ChannelState>();
  const recent = new RecentHistory();
  const owners = new WeakMap<ChannelState, Channel>();

  /**
   * Handle incoming messages
   * @param message Message object
   */
  function onMessage(message: Message) {
    recent.invalidate(message.channelId);
    const entry = cache.get(message.channelId);
    if (entry?.atEnd) {
      if (entry.messages.length >= 50) entry.atStart = false;
      entry.messages = [message, ...entry.messages].slice(0, 50);
    }
  }

  /**
   * Handle deleted messages
   */
  function onMessageDelete(message: { id: string; channelId: string }) {
    recent.invalidate(message.channelId);
    const entry = cache.get(message.channelId);
    if (entry) {
      entry.messages = entry.messages.filter((msg) => msg.id !== message.id);
    }
  }

  // Only release inactive channel snapshots. Drafts and the open timeline live separately.
  function trimHistory() {
    recent.clear();
    while (cache.size > 3) cache.delete(cache.keys().next().value!);
  }
  let idle: ReturnType<typeof setTimeout>;
  function onVisibility() {
    clearTimeout(idle);
    if (document.hidden) idle = setTimeout(trimHistory, budget().idleMs);
  }

  createEffect(() => {
    const limit = budget().chats;
    while (cache.size > limit) cache.delete(cache.keys().next().value!);
    if (resourceMode() !== "balanced") recent.clear();
    onVisibility();
  });

  // Add listener for messages
  onMount(() => {
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("gangio:trim", trimHistory);
    props.client.addListener("messageCreate", onMessage);
    props.client.addListener("messageDelete", onMessageDelete);
  });

  onCleanup(() => {
    clearTimeout(idle);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("gangio:trim", trimHistory);
    props.client.removeListener("messageCreate", onMessage);
    props.client.removeListener("messageDelete", onMessageDelete);
  });

  // Clear cache when we reconnect
  createEffect(
    on(
      () => lifecycle.lifecycle.state(),
      (state) => {
        if (state === State.Connected) {
          cache.clear();
          recent.clear();
        }
      },
      { defer: true },
    ),
  );

  return (
    <CacheContext.Provider
      value={{
        preload(channel) {
          if (resourceMode() === "balanced" && !document.hidden && !cache.has(channel.id) && lifecycle.lifecycle.state() === State.Connected) {
            recent.warm(channel);
          }
        },
        load: (channel, nearby) => recent.load(channel, nearby),
        manage(channel, state) {
          if (cache.size >= budget().chats) cache.delete(cache.keys().next().value!);
          owners.set(state, channel);
          cache.set(channel.id, state);
        },
        unmanage(channel) {
          const state = cache.get(channel.id);
          cache.delete(channel.id);
          if (!state || owners.get(state) !== channel) return;
          if (channel.type === "TextChannel" &&
              !channel.havePermission("ViewChannel", "ReadMessageHistory")) return;
          return state;
        },
      }}
    >
      {props.children}
    </CacheContext.Provider>
  );
}

export function useMessageCache() {
  return useContext(CacheContext);
}
