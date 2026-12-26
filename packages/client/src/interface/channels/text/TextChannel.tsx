import { voiceUnread } from "@revolt/ui/components/features/voice/callCard/voiceUnread";
import {
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  useContext,
} from "solid-js";

import { css, cva } from "styled-system/css";
import { styled } from "styled-system/jsx";
import { decodeTime, ulid } from "ulid";

import { Trans } from "@lingui-solid/solid/macro";
import { EmailGate } from "@revolt/app/interface/EmailConfirm";
import { emailConfirmed } from "@revolt/common/lib/emailConfirm";
import { setSpotlight, spotlight } from "@revolt/common/lib/spotlight";
import { DraftMessages, Messages, useClearFailed } from "@revolt/app";
import { useClient } from "@revolt/client";
import { GENNIE_ID, OFFICIAL_ACCOUNT_ID, watchChannelSocial } from "@revolt/common/lib/gangio";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { Keybind, KeybindAction, createKeybind } from "@revolt/keybinds";
import { useNavigate, useSmartParams } from "@revolt/routing";
import { useState } from "@revolt/state";
import { LAYOUT_SECTIONS } from "@revolt/state/stores/Layout";
import {
  BelowFloatingHeader,
  Header,
  NewMessages,
  Text,
  TypingIndicator,
  main,
} from "@revolt/ui";
import { VoiceChannelCallCardMount } from "@revolt/ui/components/features/voice/callCard/VoiceCallCard";
import { useVoice } from "@revolt/rtc";

import { ChannelHeader } from "../ChannelHeader";
import { ChannelPageProps } from "../ChannelPage";

import { MessageComposition } from "./Composition";
import { isRequestChannel } from "@revolt/common/lib/messageRequests";
import { RequestBar } from "../../MessageRequests";
import { ThreadPanel } from "../Threads";
import { MobileMenu } from "../../navigation/MobileMenu";
import { MemberSidebar } from "./MemberSidebar";
import { TextSearchSidebar } from "./TextSearchSidebar";
import { parseSearch } from "./searchFilters";
import { RecapCard } from "./RecapCard";

/**
 * State of the channel sidebar
 */
export type SidebarState =
  | {
      state: "search";
      query: string;
    }
  | {
      /** a thread open beside the channel */
      state: "thread";
      id: string;
    }
  | {
      state: "default";
    };

/**
 * Channel component
 */
export function TextChannel(props: ChannelPageProps) {
  const state = useState();
  const phone = useContext(MobileMenu);
  const client = useClient();
  const voice = useVoice();
  useClearFailed(() => props.channel.id);

  // Last unread message id
  const [lastId, setLastId] = createSignal<string>();

  // Read highlighted message id from parameters
  const params = useSmartParams();
  const navigate = useNavigate();

  /**
   * Message id to be highlighted
   * @returns Message Id
   */
  const highlightMessageId = () => params().messageId;

  const inCall = () => voice.channel()?.id === props.channel.id;

  const canConnect = () =>
    props.channel.isVoice && props.channel.havePermission("Connect");

  // Voice channels in servers open as a call stage; chat is a side panel
  // (locked voice channels still open as a room: the join screen explains the lock)
  /** DM with the official Gangio account: read-only */
  const isOfficialDM = () =>
    props.channel.type === "DirectMessage" &&
    (props.channel.recipientIds.has(OFFICIAL_ACCOUNT_ID) || props.channel.recipientIds.has(GENNIE_ID)) &&
    client().user?.id !== OFFICIAL_ACCOUNT_ID &&
    client().user?.id !== GENNIE_ID;
  /** Gennie's DM gets its own read-only note */
  const isGennieDM = () => props.channel.recipientIds.has(GENNIE_ID);

  const voiceRoom = () =>
    props.channel.isVoice &&
    props.channel.type !== "DirectMessage" &&
    props.channel.type !== "Group";

  const [chatOpen, setChatOpen] = createSignal(false);
  createEffect(on(() => props.channel.id, () => setChatOpen(false)));

  const stageChat = {
    open: chatOpen,
    toggle: () => setChatOpen((open) => !open),
    unread: createMemo(() => voiceRoom() ? voiceUnread(client, props.channel) : 0),
  };

  // Get a reference to the message box's load latest function
  let jumpToBottomRef: ((nearby?: string) => void) | undefined;

  // Get a reference to the message list's "end status"
  let atEndRef: (() => boolean) | undefined;

  // Follow live polls and super reactions for this channel
  createEffect(
    on(
      () => props.channel.id,
      (id) => onCleanup(watchChannelSocial(id)),
    ),
  );

  // Where you left off when you opened the channel; kept (unlike lastId) after
  // the channel gets marked read, so the recap card can stay up
  const [recapFrom, setRecapFrom] = createSignal<string>();
  createEffect(
    on(
      () => props.channel.id,
      (id) =>
        setRecapFrom(
          props.channel.unread
            ? (client().channelUnreads.get(id)?.lastMessageId as string | undefined)
            : undefined,
        ),
    ),
  );

  // Store last unread message id
  createEffect(
    on(
      () => props.channel.id,
      (id) =>
        setLastId(
          props.channel.unread
            ? (client().channelUnreads.get(id)?.lastMessageId as string)
            : undefined,
        ),
    ),
  );

  // The channel gets marked read on the server as soon as you look at it. The
  // line stays where your unread messages began, so nothing jumps while you
  // read; the bar goes once you have seen that line. Both only ever cover what
  // came in while you weren't looking, not what arrives while you are here.
  const [newUntil, setNewUntil] = createSignal<string>();
  const [seen, setSeen] = createSignal(false);
  createEffect(
    on(
      () => props.channel.id,
      () => {
        setSeen(false);
        setNewUntil(props.channel.lastMessageId);
      },
    ),
  );

  const loadedNew = createMemo(() => {
    const from = lastId();
    const until = newUntil();
    if (!from || !until) return [];
    return client().messages.filter(
      (m) => m.channelId === props.channel.id && m.id > from && m.id <= until,
    );
  });
  /** Messages after the marker that are loaded here (at least this many are new) */
  const newCount = () => loadedNew().filter((m) => !m.author?.self).length;
  /** Nothing but our own messages, sent from another device: not news to us */
  const onlyOwn = () => loadedNew().length > 0 && newCount() === 0;
  const barFrom = () => (seen() || onlyOwn() ? undefined : lastId());

  // the bar has done its job after the line was on screen for two seconds, when
  // you wrote something, or after a while at the bottom of the chat
  createEffect(() => {
    if (!barFrom()) return;
    let looks = 0;
    let atBottom = 0;
    const timer = setInterval(() => {
      if (!document.hasFocus()) return;
      const last = props.channel.lastMessage;
      if (last?.author?.self && last.id > (newUntil() ?? "")) return setSeen(true);
      if (atEndRef?.() && ++atBottom >= 30) return setSeen(true);
      const box = document.querySelector("[data-new-line]")?.getBoundingClientRect();
      const visible = box && box.height > 0 && box.top >= 0 && box.bottom <= window.innerHeight;
      looks = visible ? looks + 1 : 0;
      if (looks >= 4) setSeen(true);
    }, 500);
    onCleanup(() => clearInterval(timer));
  });

  // leaving the window with everything seen: start clean, so coming back only
  // marks what arrived in between
  function onBlur() {
    if (seen() || onlyOwn()) setLastId(undefined);
  }
  window.addEventListener("blur", onBlur);
  onCleanup(() => window.removeEventListener("blur", onBlur));

  // Mark channel as read whenever it is marked as unread
  createEffect(
    on(
      // must be at the end of the conversation
      () => (!voiceRoom() || chatOpen()) && props.channel.unread && (atEndRef ? atEndRef() : true),
      (unread) => {
        if (unread) {
          if (document.hasFocus()) {
            // acknowledge the message
            props.channel.ack();
          } else {
            // otherwise mark this location as the last read location
            if (!lastId()) {
              setSeen(false);
              // (taking away one second from the seed)
              setLastId(ulid(decodeTime(props.channel.lastMessageId!) - 1));
            }
            setNewUntil(props.channel.lastMessageId);
          }
        }
      },
    ),
  );

  // Mark as read on re-focus
  function onFocus() {
    if ((!voiceRoom() || chatOpen()) && props.channel.unread && (atEndRef ? atEndRef() : true)) {
      props.channel.ack();
    }
  }

  // (on window: the document never gets a focus event of its own)
  window.addEventListener("focus", onFocus);
  onCleanup(() => window.removeEventListener("focus", onFocus));

  // Esc leaves Spotlight; switching channels drops it too
  const onSpotlightKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && spotlight()) setSpotlight(undefined);
  };
  document.addEventListener("keydown", onSpotlightKey);
  onCleanup(() => document.removeEventListener("keydown", onSpotlightKey));
  // The id is taken beforehand: reading props while the page is being torn down
  // makes the router tear it down a second time, and it stays stuck after that
  createEffect(
    on(
      () => props.channel.id,
      (id) =>
        onCleanup(() => {
          if (spotlight()?.channelId === id) setSpotlight(undefined);
        }),
    ),
  );

  // Register ack/jump latest
  createKeybind(KeybindAction.CHAT_JUMP_END, () => {
    if (voiceRoom() && !chatOpen()) return;
    // Mark channel as read if not already
    if (props.channel.unread) {
      props.channel.ack();
    }

    // Clear the last unread id
    if (lastId()) {
      setLastId(undefined);
    }

    // Scroll to the bottom
    jumpToBottomRef?.();
  });

  // Sidebar scroll target
  let sidebarScrollTargetElement!: HTMLDivElement;

  // Sidebar state
  const [sidebarState, setSidebarState] = createSignal<SidebarState>({
    state: "default",
  });

  // todo: in the future maybe persist per ID?
  createEffect(
    on(
      () => props.channel.id,
      () => setSidebarState({ state: "default" }),
    ),
  );

  return (
    <>
      <Header placement="primary">
        <ChannelHeader
          channel={props.channel}
          sidebarState={sidebarState}
          setSidebarState={setSidebarState}
        />
      </Header>
      <Content>
        <main
          class={main()}
          style={
            voiceRoom()
              ? { "flex-direction": "row", gap: "var(--gap-md)", padding: 0, background: "transparent" }
              : { background: "var(--gangio-chat)" }
          }
        >
          <Show when={voiceRoom()}>
            <div class={stageArea}>
              <VoiceChannelCallCardMount channel={props.channel} chat={stageChat} />
            </div>
          </Show>
          <div
            class={voiceRoom() ? chatPanel : undefined}
            style={
              voiceRoom()
                ? { display: chatOpen() ? "flex" : "none" }
                : { display: "contents" }
            }
          >
          <Show
            when={!voiceRoom() && canConnect() && inCall()}
            fallback={
              <BelowFloatingHeader>
                <div>
                  <NewMessages
                    lastId={barFrom}
                    count={newCount()}
                    jumpBack={() => navigate(lastId()!)}
                    dismiss={() => {
                      setLastId();
                      props.channel.ack();
                    }}
                  />
                </div>
                <Show when={recapFrom()} keyed>
                  {(from) => (
                    <span
                      style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        top: barFrom() ? "44px" : "0",
                        display: "block",
                        "pointer-events": "none",
                      }}
                    >
                      <RecapCard channel={props.channel} lastId={from} jump={(id) => navigate(id)} />
                    </span>
                  )}
                </Show>
              </BelowFloatingHeader>
            }
          >
            <div style={{ position: "relative", height: "40vh", "flex-shrink": 0 }}>
              <VoiceChannelCallCardMount channel={props.channel} />
            </div>
          </Show>

          <Messages
            channel={props.channel}
            lastReadId={() => (onlyOwn() ? undefined : lastId())}
            pendingMessages={(pendingProps) => (
              <DraftMessages
                channel={props.channel}
                tail={pendingProps.tail}
                sentIds={pendingProps.ids}
              />
            )}
            typingIndicator={
              <TypingIndicator
                users={props.channel.typing}
                ownId={client().user!.id}
              />
            }
            highlightedMessageId={highlightMessageId}
            clearHighlightedMessage={() => navigate(".")}
            atEndRef={(ref) => (atEndRef = ref)}
            jumpToBottomRef={(ref) => (jumpToBottomRef = ref)}
          />

          <Show when={spotlight()?.channelId === props.channel.id}>
            <SpotlightBar>
              <Symbol size={18} fill>
                flare
              </Symbol>
              <span>
                <Trans>
                  Spotlight on <strong>{spotlight()!.name}</strong>. Their messages and replies to them stay lit.
                </Trans>
              </span>
              <button type="button" onClick={() => setSpotlight(undefined)}>
                <Trans>Exit</Trans>
              </button>
            </SpotlightBar>
          </Show>

          <Show when={props.channel.type === "DirectMessage" && isRequestChannel(props.channel.id)}>
            <RequestBar channelId={props.channel.id} name={props.channel.recipient?.displayName ?? ""} />
          </Show>
          <Show
            when={!isOfficialDM()}
            fallback={
              <OfficialNotice>
                <Symbol size={20}>verified</Symbol>
                <span>
                  <Show
                    when={isGennieDM()}
                    fallback={
                      <Trans>
                        This is the official Gangio account. You can't reply here. Need help? Ask in #help on the Official Server.
                      </Trans>
                    }
                  >
                    <Trans>
                      Gennie is Gangio's built-in app. It only sends updates, so you can't reply here. Need help? Ask in #help on the Official Server.
                    </Trans>
                  </Show>
                </span>
              </OfficialNotice>
            }
          >
            <Show
              when={emailConfirmed() || !props.channel.serverId}
              fallback={
                <EmailGate
                  variant="bar"
                  description={<Trans>Confirm your email to talk in this community.</Trans>}
                />
              }
            >
              <MessageComposition
                channel={props.channel}
                onMessageSend={() => jumpToBottomRef?.()}
              />
            </Show>
          </Show>
          </div>
        </main>
        <Show
          when={
            sidebarState().state === "thread" &&
            client().channels.get((sidebarState() as { id: string }).id)
          }
          keyed
        >
          {(thread) => <ThreadPanel thread={thread} onClose={() => setSidebarState({ state: "default" })} />}
        </Show>
        <Show
          when={
            sidebarState().state !== "thread" &&
            (((phone?.mobile()
              ? phone.members()
              : state.layout.getSectionState(LAYOUT_SECTIONS.MEMBER_SIDEBAR, true)) &&
              props.channel.type !== "SavedMessages") ||
            sidebarState().state !== "default")
          }
        >
          <Show when={phone?.mobile()}>
            <Shade
              onClick={() => {
                phone!.setMembers(false);
                setSidebarState({ state: "default" });
              }}
            />
          </Show>
          <div
            ref={sidebarScrollTargetElement}
            use:scrollable={{
              direction: "y",
              showOnHover: true,
              class: sidebar({ panel: sidebarState().state !== "default" }),
            }}
            style={{
              width: sidebarState().state !== "default" ? "360px" : (props.channel.type === "DirectMessage" ? "330px" : ""),
            }}
          >
            <Switch
              fallback={
                <MemberSidebar
                  channel={props.channel}
                  scrollTargetElement={sidebarScrollTargetElement}
                />
              }
            >
              <Match when={sidebarState().state === "search"}>
                <TextSearchSidebar
                  channel={props.channel}
                  query={parseSearch((sidebarState() as { query: string }).query)}
                  onClose={() => setSidebarState({ state: "default" })}
                />
              </Match>
            </Switch>

            <Show when={sidebarState().state !== "default"}>
              <Keybind
                keybind={KeybindAction.CLOSE_SIDEBAR}
                onPressed={() => setSidebarState({ state: "default" })}
              />
            </Show>
          </div>
        </Show>
      </Content>
    </>
  );
}

/**
 * Main content row layout
 */
/**
 * Shown instead of the message box in the official account's DM
 */
const OfficialNotice = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    margin: "0 var(--gap-md) var(--gap-md)",
    padding: "14px 18px",
    borderRadius: "16px",
    fontSize: "14px",
    fontWeight: 500,
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    "& > span:first-child": { color: "var(--md-sys-color-primary)", flexShrink: 0 },
  },
});

const Content = styled("div", {
  base: {
    display: "flex",
    flexDirection: "row",
    flexGrow: 1,
    minWidth: 0,
    minHeight: 0,
    position: "relative",
  },
});

/**
 * Base styles
 */
/** Behind the member list on phones; tapping it closes the list */
const Shade = styled("div", {
  base: { position: "absolute", inset: 0, zIndex: 19, background: "rgba(0, 0, 0, 0.5)", animation: "gangioFade 0.16s ease-out" },
});

const sidebar = cva({
  base: {
    flexShrink: 0,
    width: "var(--gangio-members-width, 296px)",
    borderInlineStart: "1px solid var(--gangio-divider)",
    // color: "var(--colours-sidebar-channels-foreground)",
    // background: "var(--colours-sidebar-channels-background)",
  },
  variants: {
    // Search results: on narrow windows they lie over the chat instead of squeezing it
    panel: {
      true: {
        "@media (max-width: 1100px)": {
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          zIndex: 20,
          maxWidth: "calc(100% - 48px)",
          background: "var(--md-sys-color-surface-container)",
          boxShadow: "-12px 0 28px -12px rgba(0, 0, 0, 0.5)",
          animation: "gangioPanelIn 0.2s cubic-bezier(.23, 1, .32, 1)",
        },
      },
    },
  },
});

/**
 * Container styles
 */
const WideSidebarContainer = styled("div", {
  base: {
    paddingRight: "var(--gap-md)",
    width: "360px",
  },
});

/**
 * Sidebar title
 */
const SidebarTitle = styled("div", {
  base: {
    padding: "var(--gap-md)",
    color: "var(--md-sys-color-on-surface)",
  },
});

/**
 * Voice channel: the call stage
 */
const stageArea = css({
  position: "relative",
  flex: 1,
  minWidth: 0,
  minHeight: 0,
});

/**
 * Voice channel: chat side panel
 */
const chatPanel = css({
  width: "380px",
  flexShrink: 0,
  minHeight: 0,
  flexDirection: "column",
  overflow: "hidden",
  borderRadius: "12px",
  background: "var(--gangio-chat)",
});

const SpotlightBar = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    margin: "0 16px 8px",
    padding: "6px 6px 6px 12px",
    borderRadius: "14px",
    fontSize: "13.5px",
    color: "var(--md-sys-color-on-surface)",
    background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, var(--md-sys-color-surface-container))",
    border: "1px solid color-mix(in srgb, var(--md-sys-color-primary) 35%, transparent)",
    animation: "gangioFadeUp 0.3s cubic-bezier(.22,1,.36,1) both",
    textAlign: "left",
    justifyContent: "flex-start",
    "& > span": { flex: 1, minWidth: 0, textAlign: "left", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
    "& .material-symbols-outlined": { color: "var(--md-sys-color-primary)" },
    "& button": {
      all: "unset",
      cursor: "pointer",
      padding: "5px 14px",
      borderRadius: "999px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
  },
});
