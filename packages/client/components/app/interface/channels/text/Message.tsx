import { ChatGhost, ghostMessage } from "@revolt/app/interface/GhostStickers";
import { For, Match, Show, Switch, createSignal, onMount, createEffect, onCleanup } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { Message as MessageInterface, WebsiteEmbed } from "stoat.js";
import { cva, css } from "styled-system/css";
import { styled } from "styled-system/jsx";
import { decodeTime } from "ulid";

import { useNavigate } from "@revolt/routing";
import { useClient } from "@revolt/client";
import { FORWARD_MESSAGE, GENESIS_GIFT_MESSAGE, GIFT_MESSAGE, OFFICIAL_ACCOUNT_ID, POLL_MESSAGE, frameFor, superBurst, superReact, supersFor } from "@revolt/common/lib/gangio";
import { OfficialTag } from "@revolt/app/interface/OfficialTag";
import { StaffBadge } from "@revolt/app/interface/StaffBadge";
import { ServerTag } from "@revolt/app/interface/ServerTag";
import { RoleIcon } from "@revolt/app/interface/RoleIcon";
import { GenesisIcon } from "@revolt/app/interface/GenesisIcon";
import { BotTag } from "@revolt/app/interface/BotTag";
import { picturesOf } from "@revolt/ui/components/features/messaging/elements/pictures";
import { useTime } from "@revolt/i18n";
import { Markdown } from "@revolt/markdown";
import { useState } from "@revolt/state";
import { useVoice } from "@revolt/rtc";
import {
  Attachment,
  Avatar,
  Button,
  Embed,
  RemovablePreview,
  MessageContainer,
  MessageReply,
  Reactions,
  SystemMessage,
  SystemMessageIcon,
  Tooltip,
  Username,
} from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { MessageContextMenu } from "../../../menus/MessageContextMenu";
import {
  floatingUserMenus,
  floatingUserMenusFromMessage,
} from "../../../menus/UserContextMenu";

import { EditMessage } from "./EditMessage";
import { ForwardCard } from "./ForwardCard";
import { GenesisGiftCard, GiftCard } from "./GiftCard";
import { PollCard } from "./PollCard";
import { dimmedBySpotlight } from "@revolt/common/lib/spotlight";
import { ToneKey, toneOf } from "@revolt/common/lib/tones";
import { CAPSULE_MESSAGE } from "@revolt/common/lib/capsules";
import { CapsuleCard } from "./CapsuleCard";

/**
 * Regex for matching URLs
 */
const RE_URL =
  /[(http(s)?)://(www.)?a-zA-Z0-9@:%._+~#=]{2,256}\.[a-z]{2,6}\b([-a-zA-Z0-9@:%_+.~#?&//=]*)/;

interface Props {
  /**
   * Message
   */
  message: MessageInterface;

  /**
   * Whether this is the tail of another message
   */
  tail?: boolean;

  /**
   * Whether to highlight this message
   */
  highlight?: boolean;

  /**
   * Whether to replace content with editor
   */
  editing?: boolean;

  /**
   * Whether this message is a link
   */
  isLink?: boolean;

  /**
   * Leave out the "replying to" line for this message, where it goes without saying
   */
  hideReplyTo?: string;
}

/**
 * Render a Message with or without a tail
 */
export function Message(props: Props) {
  const dayjs = useTime();
  const state = useState();
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const [unavailable, setUnavailable] = createSignal("");
  const bookmark = () => {
    if (props.message.channel?.type !== "SavedMessages") return;
    const link = props.message.content?.split("\n").at(-1)?.trim();
    if (!link?.startsWith(location.origin + "/")) return;
    return link.slice(location.origin.length).match(/^\/(?:server\/[A-Z0-9]{26}\/)?channel\/([A-Z0-9]{26})(?:\/|\?post=)([A-Z0-9]{26})$/);
  };
  const toneLabel = (tone: ToneKey) => {
    switch (tone) {
      case "joke":
        return t`joke`;
      case "serious":
        return t`serious`;
      case "question":
        return t`question`;
      case "hype":
        return t`hype`;
      case "venting":
        return t`venting`;
      case "sarcasm":
        return t`sarcasm`;
    }
  };

  const [isHovering, setIsHovering] = createSignal(false);

  /**
   * React with an emoji
   * @param emoji Emoji
   */
  const react = (emoji: string) => props.message.react(emoji);

  /** Super react with any emoji from the picker: costs coins, plays a burst */
  const superReactWith = async (emoji: string) => {
    const message = props.message;
    await superReact(state.auth.getSession()?.token, message.channelId, message.id, emoji);
    if (!message.reactions.get(emoji)?.has(client().user!.id)) await message.react(emoji).catch(() => {});
  };

  /**
   * Remove emoji reaction
   * @param emoji Emoji
   */
  const unreact = (emoji: string) => props.message.unreact(emoji);

  return (
    <MessageContainer
      message={props.message}
      onHover={setIsHovering}
      username={
        <div
          use:floating={floatingUserMenusFromMessage(props.message)}
          style={{ display: "inline-flex", "align-items": "center", gap: "6px", "min-width": 0 }}
        >
          <Username
            username={
              props.message.masquerade?.name ??
              props.message.member?.nickname ??
              props.message.author?.displayName ??
              props.message.author?.username ??
              props.message.username
            }
            colour={props.message.roleColour!}
            userId={
              props.message.masquerade ? undefined : props.message.authorId
            }
          />
          <Show when={!props.message.masquerade && props.message.member}>
            <RoleIcon
              serverId={props.message.channel?.serverId}
              roleIds={props.message.member?.roles}
              size={18}
            />
          </Show>
          <Show when={!props.message.masquerade}>
            <GenesisIcon userId={props.message.authorId} size={14} />
            <ServerTag userId={props.message.authorId} />
          </Show>
          <Show when={toneOf(props.message.content)}>
            {(tone) => (
              <span class={toneChip} style={{ "--tone": tone().colour }}>
                <span class="label">{toneLabel(tone().key)}</span>
              </span>
            )}
          </Show>
        </div>
      }
      avatar={
        <div
          class={avatarContainer()}
          use:floating={floatingUserMenusFromMessage(props.message)}
        >
          <Avatar
            size={36}
            frame={frameFor(props.message.authorId)}
            src={
              isHovering()
                ? props.message.animatedAvatarURL
                : props.message.avatarURL
            }
          />
        </div>
      }
      contextMenu={() => <MessageContextMenu message={props.message} />}
      tone={toneOf(props.message.content)?.colour}
      dimmed={dimmedBySpotlight(props.message, (id) => client().messages.get(id)?.authorId)}
      timestamp={props.message.createdAt}
      edited={props.message.content?.startsWith("[CALL_START_EVENT:") || props.message.content?.startsWith("[CALL_END_EVENT:") ? undefined : props.message.editedAt}
      mentioned={props.message.mentioned}
      highlight={props.highlight}
      editing={props.editing}
      isLink={props.isLink}
      tail={props.tail || state.settings.getValue("appearance:compact_mode")}
      header={
        <Show when={props.message.replyIds}>
          <For each={props.message.replyIds?.filter((id) => id !== props.hideReplyTo)}>
            {(reply_id) => {
              /**
               * Signal the actual message
               */
              const message = () => client().messages.get(reply_id);

              onMount(() => {
                if (!message()) {
                  props.message.channel!.fetchMessage(reply_id);
                }
              });

              return (
                <MessageReply
                  mention={props.message.mentionIds?.includes(
                    message()!.authorId!,
                  )}
                  message={message()}
                />
              );
            }}
          </For>
        </Show>
      }
      info={
        <Switch fallback={<div />}>
          <Match
            when={
              props.message.masquerade &&
              props.message.authorId === "01FHGJ3NPP7XANQQH8C2BE44ZY"
            }
          >
            <Tooltip
              content={t`Message was sent on another platform`}
              placement="top"
            >
              <Symbol size={16}>link</Symbol>
            </Tooltip>
          </Match>
          <Match when={props.message.authorId === OFFICIAL_ACCOUNT_ID}>
            <OfficialTag />
          </Match>
          <Match when={props.message.author?.privileged}>
            <StaffBadge />
          </Match>
          <Match when={props.message.author?.bot}>
            <BotTag userId={props.message.authorId} />
          </Match>
          <Match when={props.message.webhook}>
            <Tooltip content={t`Webhook`} placement="top">
              <Symbol size={16} fill>
                cloud
              </Symbol>
            </Tooltip>
          </Match>
          <Match when={props.message.isSuppressed}>
            <Tooltip content={t`Silent`} placement="top">
              <Symbol size={16} fill>
                notifications_off
              </Symbol>
            </Tooltip>
          </Match>
          <Match
            when={
              props.message.authorId &&
              dayjs().diff(decodeTime(props.message.authorId), "day") < 1
            }
          >
            <NewUser>
              <Tooltip content={t`New to Gangio`} placement="top">
                <Symbol size={16} fill>
                  spa
                </Symbol>
              </Tooltip>
            </NewUser>
          </Match>
          <Match
            when={
              props.message.member &&
              dayjs().diff(props.message.member.joinedAt, "day") < 1
            }
          >
            <NewUser>
              <Tooltip content={t`New to the server`} placement="top">
                <Symbol size={16}>spa</Symbol>
              </Tooltip>
            </NewUser>
          </Match>
          {/* <Match when={props.message.authorId === "01EX2NCWQ0CHS3QJF0FEQS1GR4"}>
            <span />
            <span>placeholder &middot; </span>
          </Match> */}
        </Switch>
      }
      compact={
        !!props.message.systemMessage ||
        state.settings.getValue("appearance:compact_mode")
      }
      infoMatch={
        <Match when={props.message.systemMessage}>
          <SystemMessageIcon
            systemMessage={props.message.systemMessage!}
            createdAt={props.message.createdAt}
            isServer={!!props.message.server}
          />
        </Match>
      }
    >
      <Show when={props.message.systemMessage}>
        <SystemMessage
          systemMessage={props.message.systemMessage!}
          menuGenerator={(user) =>
            user
              ? floatingUserMenus(
                  user!,
                  // TODO: try to fetch on demand member
                  props.message.server?.getMember(user!.id),
                )
              : {}
          }
          isServer={!!props.message.server}
        />
      </Show>
      <Switch>
        <Match when={props.editing}>
          <EditMessage message={props.message} />
        </Match>
        <Match when={props.message.content?.startsWith("[CALL_START_EVENT:") || props.message.content?.startsWith("[CALL_END_EVENT:") || props.message.content === "[CALL_START_EVENT]"}>
          <CallEventCard message={props.message} />
        </Match>
        <Match when={props.message.content?.match(GENESIS_GIFT_MESSAGE)}>
          {(m) => <GenesisGiftCard id={m()[1]} />}
        </Match>
        <Match when={props.message.content?.match(ghostMessage)}>
          {(match) => <ChatGhost match={match()} author={props.message.authorId ?? ""} />}
        </Match>
        <Match when={props.message.content?.match(GIFT_MESSAGE)}>
          {(m) => <GiftCard id={m()[1]} />}
        </Match>
        <Match when={props.message.content?.match(POLL_MESSAGE)}>
          {(m) => <PollCard id={m()[1]} channel={props.message.channelId} />}
        </Match>
        <Match when={props.message.content?.match(CAPSULE_MESSAGE)}>
          {(m) => <CapsuleCard id={m()[1]} authorId={props.message.authorId} />}
        </Match>
        <Match when={props.message.content?.match(FORWARD_MESSAGE)}>
          {(m) => <ForwardCard id={m()[1]} />}
        </Match>
        <Match when={bookmark()}>{match =>
          <div>
            <button type="button" style={{color:"var(--md-sys-color-primary)",cursor:"pointer",background:"none",border:"0","font-weight":600}}
              onClick={async () => {
                const [path,id,target] = match();
                const channel = client().channels.get(id);
                try {
                  if (!channel || !channel.havePermission("ViewChannel","ReadMessageHistory")) throw new Error();
                  await channel.fetchMessage(target);
                  navigate(path);
                } catch { setUnavailable(props.message.id); }
              }}>{props.message.content.includes("\n") ? props.message.content.split("\n")[0] : t`Open bookmarked message`} ↗</button>
            <Show when={unavailable() === props.message.id}><small role="status">{t`The original may have been deleted, access changed, or the connection failed.`}</small></Show>
          </div>
        }</Match>
        <Match when={props.message.content}>
          <BreakText>
            <Markdown content={props.message.content!} />
          </BreakText>
        </Match>
      </Switch>
      <Show when={props.message.attachments}>
        <For each={props.message.attachments}>
          {(attachment) => (
            <Attachment message={props.message} file={attachment} pictures={picturesOf(props.message.attachments, props.message.embeds)} />
          )}
        </For>
      </Show>
      <Show when={props.message.embeds}>
        <For each={props.message.embeds?.filter((e) => !isInviteEmbed(e))}>
          {(embed) => (
            <RemovablePreview message={props.message} embed={embed}>
              <Embed embed={embed} message={props.message} pictures={picturesOf(props.message.attachments, props.message.embeds)} />
            </RemovablePreview>
          )}
        </For>
      </Show>
      <Reactions
        reactions={props.message.reactions as never as Map<string, Set<string>>}
        interactions={props.message.interactions}
        userId={client().user!.id}
        supers={supersFor(props.message.channelId, props.message.id)}
        burst={superBurst()?.message === props.message.id ? superBurst() : undefined}
        addReaction={react}
        superReaction={props.message.channel?.havePermission("React") ? superReactWith : undefined}
        removeReaction={unreact}
        sendGIF={(content) =>
          props.message?.channel?.sendMessage({
            content,
            replies: [{ id: props.message.id, mention: true }],
          })
        }
      />
    </MessageContainer>
  );
}

/**
 * New user indicator
 */
const NewUser = styled("div", {
  base: {
    fill: "var(--md-sys-color-primary)",
  },
});

/**
 * Avatar container
 */
const avatarContainer = cva({
  base: {
    height: "fit-content",
    borderRadius: "var(--borderRadius-circle)",
  },
});

/**
 * Break all text and prevent overflow from math blocks
 */
const BreakText = styled("div", {
  base: {
    wordBreak: "break-word",

    "& .math": {
      overflowX: "auto",
      overflowY: "hidden",
      maxHeight: "100vh",
    },
  },
});

/**
 * Call event card
 */
function CallEventCard(props: { message: MessageInterface }) {
  const voice = useVoice();
  const { t } = useLingui();
  
  const isEndEvent = () => props.message.content?.startsWith("[CALL_END_EVENT:");
  
  const getParts = () => props.message.content?.split(":") || [];
  const sessionStart = () => {
    // Fallback for old "[CALL_START_EVENT]" without timestamp
    if (props.message.content === "[CALL_START_EVENT]") return props.message.createdAt.getTime();
    return parseInt(getParts()[1]) || props.message.createdAt.getTime();
  };
  const finalDuration = () => isEndEvent() ? parseInt(getParts()[2]) : 0;

  const inThisCall = () => voice.channel()?.id === props.message.channelId;

  const isThisCallActive = () => {
    if (isEndEvent()) return false;
    const start = sessionStart();
    
    const participants = [...(props.message.channel?.voiceParticipants.values() || [])];
    if (participants.length === 0) return false;
    
    const currentCallStart = Math.min(...participants.map(p => p.joinedAt.getTime()));
    return start >= currentCallStart - 10000; // 10 second grace period
  };

  const [liveDuration, setLiveDuration] = createSignal(0);

  createEffect(() => {
    if (isThisCallActive()) {
      setLiveDuration(Math.floor((Date.now() - sessionStart()) / 1000));
      const interval = setInterval(() => {
        setLiveDuration(Math.floor((Date.now() - sessionStart()) / 1000));
      }, 1000);
      onCleanup(() => clearInterval(interval));
    }
  });

  const formatDuration = (seconds: number) => {
    if (!seconds || seconds < 0) return "";
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const displayDuration = () => {
    if (isThisCallActive()) return formatDuration(liveDuration());
    if (isEndEvent()) return formatDuration(finalDuration());
    return null;
  };

  return (
    <div
      class={css({
        background: "var(--md-sys-color-surface-container)",
        padding: "var(--gap-md)",
        borderRadius: "var(--borderRadius-lg)",
        marginTop: "var(--gap-sm)",
        display: "flex",
        flexDirection: "column",
        gap: "var(--gap-md)",
        maxWidth: "320px",
        border: "1px solid var(--md-sys-color-outline-variant)",
        boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
      })}
    >
      <div class={css({ display: "flex", alignItems: "center", gap: "var(--gap-md)" })}>
        <div
          class={css({
            background: "var(--md-sys-color-primary)",
            color: "var(--md-sys-color-on-primary)",
            padding: "10px",
            borderRadius: "12px",
            display: "flex",
            boxShadow: "0 2px 4px rgba(0,0,0,0.2)",
          })}
        >
          <Symbol size={24}>voice_chat</Symbol>
        </div>
        <div class={css({ display: "flex", flexDirection: "column" })}>
          <div class={css({ fontWeight: "bold", fontSize: "14px" })}>{t`Voice Call`}</div>
          <div class={css({ fontSize: "12px", opacity: 0.7 })}>
            {isThisCallActive()
              ? inThisCall() && voice.state() === "CONNECTING"
                ? t`Connecting...`
                : inThisCall() && voice.state() === "RECONNECTING"
                ? t`Reconnecting...`
                : t`Call in progress`
              : t`Call ended`}
            <Show when={displayDuration()}>
              {" • " + displayDuration()}
            </Show>
          </div>
        </div>
      </div>
      <Show when={isThisCallActive()}>
        <Show
          when={!inThisCall()}
          fallback={
            <Button
              variant="_error"
              size="small"
              onPress={() => voice.disconnect()}
              class={css({ width: "100%", justifyContent: "center" })}
            >
              <Symbol size={18}>call_end</Symbol>
              {t`Leave Call`}
            </Button>
          }
        >
          <Button
            variant="tonal"
            size="small"
            onPress={() => voice.connect(props.message.channel!)}
            class={css({ width: "100%", justifyContent: "center" })}
          >
            <Symbol size={18}>call</Symbol>
            {t`Join Call`}
          </Button>
        </Show>
      </Show>
    </div>
  );
}

/**
 * Invite links already render as an invite card, so drop their website preview
 */
const INVITE_HOSTS = ["gangio.pro", "gangio.chromemt2.fun", "stt.gg", "rvlt.gg"];
function isInviteEmbed(embed: unknown): boolean {
  const e = embed as { url?: string; originalUrl?: string; original_url?: string };
  const href = e.originalUrl ?? e.original_url ?? e.url;
  if (!href) return false;
  try {
    const url = new URL(href);
    const host = url.host.replace(/^www\./, "");
    if (host !== location.host && !INVITE_HOSTS.includes(host)) return false;
    return /^\/(invite\/)?[\w\d]+\/?$/.test(url.pathname) &&
      (url.pathname.startsWith("/invite/") || host === "stt.gg" || host === "rvlt.gg");
  } catch {
    return false;
  }
}

/** Tone next to the name: a small dot, the label slides out on hover (takes no room otherwise) */
const toneChip = css({
  display: "inline-flex",
  alignItems: "center",
  gap: "5px",
  height: "18px",
  paddingInline: "5px",
  marginInline: "-2px",
  borderRadius: "6px",
  whiteSpace: "nowrap",
  fontSize: "10.5px",
  fontWeight: 700,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  color: "var(--tone)",
  transition: "background 0.18s",
  "&::before": {
    content: '""',
    flexShrink: 0,
    width: "6px",
    height: "6px",
    borderRadius: "50%",
    background: "var(--tone)",
  },
  "& .label": {
    maxWidth: 0,
    overflow: "hidden",
    opacity: 0,
    transition: "max-width 0.22s ease, opacity 0.18s",
  },
  ".group:hover &": {
    background: "color-mix(in srgb, var(--tone) 12%, transparent)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--tone) 28%, transparent)",
    "& .label": { maxWidth: "90px", opacity: 1 },
  },
});
