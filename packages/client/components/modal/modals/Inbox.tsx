import { For, JSX, Match, Show, Switch, createMemo, createSignal, onMount } from "solid-js";
import { Portal } from "solid-js/web";
import { Motion, Presence } from "solid-motionone";

import { useLingui } from "@lingui-solid/solid/macro";
import type { Channel } from "stoat.js";
import { styled } from "styled-system/jsx";

import {
  type OfficialMessage,
  markOfficialMessagesRead,
  refreshOfficialMessages,
  stripMarkdown,
  unreadOfficialMessages,
} from "@revolt/common/lib/gangio";
import { useClient } from "@revolt/client";
import { Markdown } from "@revolt/markdown";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Avatar, DialogProps } from "@revolt/ui";
import { Invite } from "@revolt/ui/components/features/messaging/elements/Invite";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import EarlyAdopterSVG from "../../../public/assets/badges/early_adopter.svg?component-solid";

import { Modals } from "../types";

type Tab = "unreads" | "mentions" | "invites" | "rewards";

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Inbox: unreads, mentions, invitations. Drops down from the title bar button
 * when opened there (anchor), otherwise sits in the middle of the screen.
 */
export function InboxModal(props: DialogProps & Modals & { type: "inbox" }) {
  const client = useClient();
  const state = useState();
  const navigate = useNavigate();
  const { t } = useLingui();

  const token = () => state.auth.getSession()?.token;
  onMount(() => refreshOfficialMessages(token()));

  const [tab, setTab] = createSignal<Tab>("unreads");
  const [openOfficial, setOpenOfficial] = createSignal<OfficialMessage>();
  const [rewardSeen, setRewardSeen] = createSignal(!!localStorage.getItem("reward_early_adopter_seen"));

  const select = (name: Tab) => {
    setOpenOfficial(undefined);
    setTab(name);
  };

  const byLatest = (a: any, b: any) => (b.lastMessageId || "").localeCompare(a.lastMessageId || "");

  const unreads = createMemo(() =>
    client()
      .channels.toList()
      .filter((channel: any) => {
        if (state.notifications.isMuted(channel)) return false;
        if (!channel.unread) return false;
        const config = state.notifications.computeForChannel(channel);
        if (config === "none") return false;
        if (config === "mention") return (channel.mentions?.size ?? 0) > 0;
        return true;
      })
      .sort(byLatest),
  );

  const mentions = createMemo(() =>
    client()
      .channels.toList()
      .filter((channel: any) => (channel.mentions?.size ?? 0) > 0)
      .sort(byLatest),
  );

  const invitations = createMemo(() =>
    client()
      .channels.toList()
      .filter((channel: any) => {
        if (channel.type !== "DirectMessage" || !channel.unread) return false;
        const last = client().messages.get(channel.lastMessageId);
        return !!last && last.authorId === channel.recipient?.id && last.authorId !== client().user?.id && !!last.contentPlain?.includes("/invite/");
      })
      .sort(byLatest),
  );

  const requests = createMemo(
    () => client().users.toList().filter((u: any) => u.relationship === "Incoming").length,
  );

  const hasReward = () => !!client().user && ((client().user!.badges ?? 0) & 256) !== 0 && !rewardSeen();

  function jumpTo(channel: any) {
    navigate(channel.path ?? `/channel/${channel.id}`);
    props.onClose();
  }

  function markAllRead() {
    markOfficialMessagesRead(token());
    for (const channel of tab() === "mentions" ? mentions() : unreads()) (channel as any).ack();
  }

  async function acceptInvite(code: string, channel: any) {
    try {
      await client().api.post(`/invites/${code as ""}`);
      channel.ack();
      const invite = await client().api.get(`/invites/${code as ""}`);
      if (invite.type === "Server") navigate(`/server/${invite.server_id}`);
      props.onClose();
    } catch {
      // already joined
    }
  }

  const tabs = (): { id: Tab; label: string; count: number }[] => [
    { id: "unreads", label: t`Unreads`, count: unreads().length + unreadOfficialMessages().length },
    { id: "mentions", label: t`Mentions`, count: mentions().length },
    { id: "invites", label: t`Invitations`, count: invitations().length },
    ...(hasReward() ? [{ id: "rewards" as Tab, label: t`Rewards`, count: 1 }] : []),
  ];

  const panel = (
    <Panel role="dialog" aria-label={t`Inbox`} onClick={(e) => e.stopPropagation()}>
      <header>
        <h2>
          <Symbol size={22} fill>
            inbox
          </Symbol>
          {t`Inbox`}
        </h2>
        <div class="tools">
          <Show when={tab() === "unreads" || tab() === "mentions"}>
            <button
              class="tool"
              aria-label={t`Mark all as read`}
              use:floating={{ tooltip: { placement: "bottom", content: t`Mark all as read` } }}
              onClick={markAllRead}
            >
              <Symbol size={20}>done_all</Symbol>
            </button>
          </Show>
          <button
            class="tool"
            data-wide=""
            aria-label={t`View friend requests`}
            use:floating={{ tooltip: { placement: "bottom", content: t`View friend requests` } }}
            onClick={() => (props.onClose(), navigate("/friends"))}
          >
            <Symbol size={20}>person_add</Symbol>
            <Show when={requests()}>
              <span class="count">{requests()}</span>
            </Show>
          </button>
        </div>
      </header>

      <nav>
        <For each={tabs()}>
          {(item) => (
            <button data-on={tab() === item.id ? "" : undefined} onClick={() => select(item.id)}>
              {item.label}
              <Show when={item.count && item.id !== "rewards"}>
                <span class="n">{item.count}</span>
              </Show>
            </button>
          )}
        </For>
      </nav>

      <div class="body">
        <Show
          when={openOfficial()}
          fallback={
            <Switch>
              <Match when={tab() === "unreads"}>
                <Show
                  when={unreads().length || unreadOfficialMessages().length}
                  fallback={
                    <Empty
                      icon="mark_chat_read"
                      title={t`You're all caught up!`}
                      text={t`Unread messages from your unmuted channels will show up here.`}
                    />
                  }
                >
                  <For each={unreadOfficialMessages()}>
                    {(message) => (
                      <Card>
                        <button
                          class="head"
                          onClick={() => {
                            setOpenOfficial(message);
                            markOfficialMessagesRead(token(), [message.id]);
                          }}
                        >
                          <Avatar
                            src={
                              /genesis/i.test(message.title)
                                ? "/assets/web/genesis-icon.svg"
                                : "/assets/web/android-chrome-192x192.png"
                            }
                            fallback="Gangio"
                            size={32}
                            shape="rounded-square"
                          />
                          <span class="where">
                            <strong>{message.title}</strong>
                            <small>{t`From Gangio`}</small>
                          </span>
                        </button>
                        <p class="preview">{stripMarkdown(message.body)}</p>
                      </Card>
                    )}
                  </For>
                  <For each={unreads()}>
                    {(channel: any) => <ChannelCard channel={channel} onJump={() => jumpTo(channel)} />}
                  </For>
                </Show>
              </Match>

              <Match when={tab() === "mentions"}>
                <Show
                  when={mentions().length}
                  fallback={
                    <Empty
                      icon="alternate_email"
                      title={t`No new mentions`}
                      text={t`When someone @mentions you, it'll show up here.`}
                    />
                  }
                >
                  <For each={mentions()}>
                    {(channel: any) => <ChannelCard channel={channel} mention onJump={() => jumpTo(channel)} />}
                  </For>
                </Show>
              </Match>

              <Match when={tab() === "invites"}>
                <Show
                  when={invitations().length}
                  fallback={
                    <Empty
                      icon="mail"
                      title={t`No pending invitations`}
                      text={t`Server invites friends send you in DMs will show up here.`}
                    />
                  }
                >
                  <For each={invitations()}>
                    {(channel: any) => {
                      const msg = () => client().messages.get(channel.lastMessageId);
                      const code = () => msg()?.contentPlain?.split("/invite/")[1]?.split(/\s/)[0];
                      return (
                        <Card>
                          <div class="head">
                            <Avatar
                              src={channel.recipient?.animatedAvatarURL ?? channel.iconURL}
                              fallback={channel.recipient?.username}
                              size={32}
                            />
                            <span class="where">
                              <strong>{channel.recipient?.displayName ?? channel.recipient?.username}</strong>
                              <small>{t`Sent you an invite`}</small>
                            </span>
                            <span class="acts">
                              <button
                                class="act"
                                data-good=""
                                aria-label={t`Join`}
                                use:floating={{ tooltip: { placement: "top", content: t`Join` } }}
                                onClick={() => code() && acceptInvite(code()!, channel)}
                              >
                                <Symbol size={20}>check</Symbol>
                              </button>
                              <button
                                class="act"
                                aria-label={t`Dismiss`}
                                use:floating={{ tooltip: { placement: "top", content: t`Dismiss` } }}
                                onClick={() => channel.ack()}
                              >
                                <Symbol size={20}>close</Symbol>
                              </button>
                            </span>
                          </div>
                          <div class="invite">
                            <Show when={code()} fallback={<p class="preview">{msg()?.contentPlain}</p>}>
                              <Invite code={code()!} hideButton />
                            </Show>
                          </div>
                        </Card>
                      );
                    }}
                  </For>
                </Show>
              </Match>

              <Match when={tab() === "rewards"}>
                <Reward>
                  <EarlyAdopterSVG />
                  <strong>{t`Congratulations!`}</strong>
                  <p>{t`You're one of our first 1000 users and got the Early Adopter badge.`}</p>
                  <button
                    onClick={() => {
                      localStorage.setItem("reward_early_adopter_seen", "true");
                      setRewardSeen(true);
                      setTab("unreads");
                    }}
                  >
                    {t`Collect badge`}
                  </button>
                </Reward>
              </Match>
            </Switch>
          }
        >
          {(message) => (
            <Official>
              <button class="back" onClick={() => setOpenOfficial(undefined)}>
                <Symbol size={18}>arrow_back</Symbol>
                {t`Back`}
              </button>
              <h3>{message().title}</h3>
              <small>{new Date(message().created_at).toLocaleString()}</small>
              <Markdown content={message().body} />
            </Official>
          )}
        </Show>
      </div>
    </Panel>
  );

  return (
    <Portal mount={document.getElementById("floating")!}>
      <Scrim data-anchored={props.anchor ? "" : undefined} onClick={props.onClose}>
        <Presence>
          <Show when={props.show}>
            <Motion.div
              style={
                props.anchor
                  ? { position: "fixed", top: `${props.anchor.top}px`, right: `${props.anchor.right}px` }
                  : undefined
              }
              initial={{ opacity: 0, scale: props.anchor ? 0.94 : 0.9, y: props.anchor ? -8 : 0 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }}
              transition={{ duration: 0.24, easing: [0.34, 1.4, 0.64, 1] }}
              class={props.anchor ? "anchored" : undefined}
            >
              {panel}
            </Motion.div>
          </Show>
        </Presence>
      </Scrim>
    </Portal>
  );
}

/** One channel with something new, Discord style: where, actions, latest message */
function ChannelCard(props: { channel: any; mention?: boolean; onJump: () => void }) {
  const { t } = useLingui();
  const client = useClient();
  const channel = () => props.channel as Channel & any;
  const last = () => client().messages.get(channel().lastMessageId);
  const isDM = () => channel().type === "DirectMessage" || channel().type === "Group";
  const title = () => channel().name ?? channel().recipient?.displayName ?? channel().recipient?.username;

  return (
    <Card>
      <div class="head">
        <button class="where-btn" onClick={props.onJump}>
          <Avatar
            src={isDM() ? (channel().recipient?.animatedAvatarURL ?? channel().iconURL) : channel().server?.animatedIconURL}
            fallback={isDM() ? title() : channel().server?.name}
            size={32}
            shape={isDM() ? undefined : "rounded-square"}
          />
          <span class="where">
            <strong>
              <Show when={!isDM()}>
                <span class="hash">#</span>
              </Show>
              {title()}
            </strong>
            <small>{isDM() ? t`Direct Message` : channel().server?.name}</small>
          </span>
        </button>
        <span class="acts">
          <Show when={props.mention}>
            <span class="badge">@{channel().mentions?.size}</span>
          </Show>
          <button
            class="act"
            aria-label={t`Jump`}
            use:floating={{ tooltip: { placement: "top", content: t`Jump` } }}
            onClick={props.onJump}
          >
            <Symbol size={20}>arrow_outward</Symbol>
          </button>
          <button
            class="act"
            aria-label={t`Mark as read`}
            use:floating={{ tooltip: { placement: "top", content: t`Mark as read` } }}
            onClick={() => channel().ack()}
          >
            <Symbol size={20}>check</Symbol>
          </button>
        </span>
      </div>
      <Show
        when={last()}
        fallback={
          <button class="msg" onClick={props.onJump}>
            <span class="none">{t`New messages`}</span>
          </button>
        }
      >
        {(msg) => (
          <button class="msg" onClick={props.onJump}>
            <Avatar src={msg().author?.animatedAvatarURL} fallback={msg().author?.username} size={36} />
            <span class="text">
              <span class="who">
                <strong>{msg().author?.displayName ?? msg().author?.username ?? t`Someone`}</strong>
                <time>
                  {msg().createdAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                </time>
              </span>
              <span class="content">{stripMarkdown(msg().contentPlain ?? "") || t`Sent an attachment`}</span>
            </span>
          </button>
        )}
      </Show>
    </Card>
  );
}

function Empty(props: { icon: string; title: string; text: string }): JSX.Element {
  return (
    <EmptyBase>
      <span class="circle">
        <Symbol size={34}>{props.icon}</Symbol>
      </span>
      <strong>{props.title}</strong>
      <p>{props.text}</p>
    </EmptyBase>
  );
}

const Scrim = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 100,
    display: "grid",
    placeItems: "center",
    background: "rgba(0, 0, 0, 0.6)",
    animation: "scrimFadeIn 0.1s forwards",
    "&[data-anchored]": { display: "block", background: "transparent" },
  },
});

const Panel = styled("div", {
  base: {
    width: "min(520px, calc(100vw - 24px))",
    height: "min(640px, calc(100vh - 96px))",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: "12px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 12px 40px rgba(0, 0, 0, 0.5), 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",

    "& header": { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 16px 8px 20px" },
    "& h2": { display: "flex", alignItems: "center", gap: "10px", margin: 0, fontSize: "20px", fontWeight: 800 },
    "& .tools": { display: "flex", gap: "8px" },
    "& .tool": {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "6px",
      minWidth: "36px",
      height: "36px",
      padding: "0 8px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background 0.12s, color 0.12s",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .tool[data-wide]": { padding: "0 10px" },
    "& .count": {
      minWidth: "20px",
      padding: "1px 6px",
      borderRadius: "10px",
      fontSize: "12px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },

    "& nav": {
      display: "flex",
      gap: "20px",
      padding: "0 20px",
      borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
    },
    "& nav button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "12px 0",
      marginBottom: "-1px",
      border: "none",
      borderBottom: "2px solid transparent",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14.5px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "color 0.12s, border-color 0.12s",
      _hover: { color: "var(--md-sys-color-on-surface)" },
    },
    "& nav button[data-on]": { color: "var(--md-sys-color-primary)", borderBottomColor: "var(--md-sys-color-primary)" },
    "& nav .n": {
      minWidth: "18px",
      padding: "0 5px",
      borderRadius: "9px",
      fontSize: "11px",
      fontWeight: 800,
      lineHeight: "18px",
      textAlign: "center",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },

    "& .body": {
      flex: 1,
      minHeight: 0,
      overflowY: "auto",
      overscrollBehavior: "contain",
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      padding: "12px",
    },
  },
});

const Card = styled("div", {
  base: {
    flexShrink: 0,
    overflow: "hidden",
    borderRadius: "10px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 5%, transparent)",

    "& button": { border: "none", font: "inherit", color: "inherit", background: "transparent" },
    "& .head": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      width: "100%",
      padding: "10px 10px 10px 12px",
      textAlign: "start",
      cursor: "default",
      borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
    },
    "& button.head": { cursor: "pointer" },
    "& .where-btn": { display: "flex", alignItems: "center", gap: "10px", flex: 1, minWidth: 0, padding: 0, cursor: "pointer", textAlign: "start" },
    "& .where": { display: "flex", flexDirection: "column", flex: 1, minWidth: 0 },
    "& .where strong": {
      display: "flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "15px",
      fontWeight: 700,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& .hash": { color: "var(--md-sys-color-outline)", fontWeight: 500 },
    "& .official": { color: "var(--md-sys-color-primary)" },
    "& .where small": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .acts": { display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 },
    "& .badge": {
      padding: "2px 7px",
      borderRadius: "10px",
      fontSize: "12px",
      fontWeight: 800,
      color: "#fff",
      background: "var(--md-sys-color-error)",
    },
    "& .act": {
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      borderRadius: "8px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant) !important",
      background: "var(--md-sys-color-surface-container-highest) !important",
      transition: "filter 0.12s, color 0.12s",
      _hover: { color: "var(--md-sys-color-on-surface) !important", filter: "brightness(1.15)" },
    },
    "& .act[data-good]": { color: "#10b981 !important" },
    "& .msg": {
      display: "flex",
      alignItems: "flex-start",
      gap: "12px",
      width: "100%",
      padding: "12px 14px",
      textAlign: "start",
      cursor: "pointer",
      transition: "background 0.12s",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 4%, transparent) !important" },
    },
    "& .text": { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
    "& .who": { display: "flex", alignItems: "baseline", gap: "8px" },
    "& .who strong": { fontSize: "14.5px", fontWeight: 700 },
    "& time": { fontSize: "11.5px", color: "var(--md-sys-color-outline)" },
    "& .content": {
      fontSize: "14px",
      lineHeight: 1.4,
      color: "var(--md-sys-color-on-surface)",
      overflowWrap: "anywhere",
      lineClamp: 3,
    },
    "& .none": { fontSize: "13.5px", fontStyle: "italic", color: "var(--md-sys-color-outline)" },
    "& .preview": {
      margin: 0,
      padding: "10px 14px 12px",
      fontSize: "13.5px",
      lineHeight: 1.45,
      color: "var(--md-sys-color-on-surface-variant)",
      lineClamp: 3,
    },
    "& .invite": { padding: "10px 12px 12px" },
  },
});

const EmptyBase = styled("div", {
  base: {
    margin: "auto",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    maxWidth: "320px",
    padding: "32px 16px",
    textAlign: "center",
    "& .circle": {
      display: "grid",
      placeItems: "center",
      width: "72px",
      height: "72px",
      marginBottom: "6px",
      borderRadius: "50%",
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
    "& strong": { fontSize: "17px", fontWeight: 800 },
    "& p": { margin: 0, fontSize: "14px", lineHeight: 1.45, color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Official = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    padding: "4px 6px",
    "& .back": {
      alignSelf: "flex-start",
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      height: "30px",
      padding: "0 10px 0 6px",
      marginBottom: "6px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& h3": { margin: 0, fontSize: "18px", fontWeight: 800 },
    "& small": { fontSize: "12px", color: "var(--md-sys-color-outline)", marginBottom: "8px" },
    "& img": { maxWidth: "100%" },
    "& pre": { whiteSpace: "pre-wrap" },
  },
});

const Reward = styled("div", {
  base: {
    margin: "auto",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "10px",
    maxWidth: "320px",
    padding: "28px 20px",
    textAlign: "center",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container-high)",
    "& svg": { width: "64px", height: "64px" },
    "& strong": { fontSize: "18px", fontWeight: 800 },
    "& p": { margin: 0, fontSize: "14px", lineHeight: 1.45, color: "var(--md-sys-color-on-surface-variant)" },
    "& button": {
      marginTop: "6px",
      height: "38px",
      padding: "0 20px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontWeight: 800,
      color: "#fff",
      background: "#10b981",
    },
  },
});
