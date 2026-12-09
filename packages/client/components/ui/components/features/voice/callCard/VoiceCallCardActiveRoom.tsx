import { createEffect, Match, Show, Switch, createSignal, onCleanup, For } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";
import {
  isTrackReference,
  TrackLoop,
  TrackReference,
  TrackRefContext,
  useEnsureParticipant,
  useIsMuted,
  useIsSpeaking,
  useMaybeTrackRefContext,
  useTrackRefContext,
  useTracks,
  VideoTrack,
} from "solid-livekit-components";

import { Track } from "livekit-client";
import { isLocal, type TrackReferenceOrPlaceholder } from "@livekit/components-core";
import { css, cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { UserContextMenu } from "@revolt/app";
import { frameFor } from "@revolt/common/lib/gangio";
import { useClient } from "@revolt/client";
import { Markdown } from "@revolt/markdown";
import { useUser } from "@revolt/markdown/users";
import { InRoom, useVoice } from "@revolt/rtc";
import { Avatar, IconButton } from "@revolt/ui/components/design";
import { OverflowingText } from "@revolt/ui/components/utils";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { NameGlow } from "../../legacy/Username";
import { VoiceStatefulUserIcons } from "../VoiceStatefulUserIcons";
import { WatchTogether } from "../WatchTogether";

import { VoiceCallCardActions } from "./VoiceCallCardActions";
import { VoiceCallCardStatus } from "./VoiceCallCardStatus";

import { Channel, Message as MessageInterface } from "stoat.js";

/**
 * Call card (active)
 */
export function VoiceCallCardActiveRoom(props: { channel?: Channel }) {
  return (
    <View>
      <Show when={props.channel}>
        {(channel) => <WatchTogether channelId={channel().id} />}
      </Show>
      <Call>
        <InRoom>
          <Participants />
        </InRoom>
      </Call>

      <VoiceCallCardStatus channel={props.channel} />
      <VoiceCallCardActions size="sm" />
    </View>
  );
}

const View = styled("div", {
  base: {
    minHeight: 0,
    height: "100%",
    width: "100%",

    gap: "var(--gap-md)",
    padding: "var(--gap-md)",

    display: "flex",
    flexDirection: "column",
  },
});

const Call = styled("div", {
  base: {
    flexGrow: 1,
    minHeight: 0,
    overflowY: "auto",
  },
});

/**
 * Which tile is on the stage.
 * undefined = automatic (first remote screen share), null = grid chosen by the user
 */
const [focusChoice, setFocusChoice] = createSignal<string | null | undefined>();
const [stageOn, setStageOn] = createSignal(false);

/**
 * Whether a tile is currently shown on the stage (the call card grows taller)
 */
export const stageActive = stageOn;

function trackKey(ref: { participant: { identity: string }; source: Track.Source }) {
  return `${ref.participant.identity}:${ref.source}`;
}

/**
 * Toggle a tile on the stage
 */
function toggleFocus(key: string) {
  setFocusChoice((current) => (current === key || (current === undefined && stageKeyNow === key) ? null : key));
}

let stageKeyNow: string | undefined;

/**
 * Participants: a grid, or a stage with a strip of the others when something is focused
 */
function Participants() {
  const { t } = useLingui();
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );

  const stageKey = () => {
    const all = tracks();
    const choice = focusChoice();
    if (choice === null) return undefined;
    if (choice && all.some((ref: TrackReferenceOrPlaceholder) => trackKey(ref) === choice)) return choice;
    const share = all.find(
      (ref: TrackReferenceOrPlaceholder) => ref.source === Track.Source.ScreenShare && !isLocal(ref.participant),
    );
    return share ? trackKey(share) : undefined;
  };

  const staged = () => {
    const key = stageKey();
    return key ? tracks().find((ref: TrackReferenceOrPlaceholder) => trackKey(ref) === key) : undefined;
  };

  const others = () => {
    const key = stageKey();
    return tracks().filter((ref: TrackReferenceOrPlaceholder) => trackKey(ref) !== key);
  };

  createEffect(() => {
    stageKeyNow = stageKey();
    setStageOn(!!stageKeyNow);
  });

  onCleanup(() => {
    stageKeyNow = undefined;
    setStageOn(false);
    setFocusChoice(undefined);
  });

  const columns = () => {
    const n = tracks().length;
    return n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4;
  };

  return (
    <Show
      when={staged()}
      keyed
      fallback={
        <Grid style={{ "grid-template-columns": `repeat(${columns()}, minmax(0, 1fr))` }}>
          <TrackLoop tracks={tracks}>
            {() => (
              <Cell>
                <ParticipantTile />
              </Cell>
            )}
          </TrackLoop>
        </Grid>
      }
    >
      {(ref) => (
        <Stage>
          <div class="main">
            <TrackRefContext.Provider value={ref}>
              <ParticipantTile />
            </TrackRefContext.Provider>
            <button
              type="button"
              class="back"
              title={t`Show everyone`}
              onClick={(e) => {
                e.stopPropagation();
                setFocusChoice(null);
              }}
            >
              <Symbol size={18}>grid_view</Symbol>
            </button>
          </div>
          <Show when={others().length}>
            <div class="strip">
              <TrackLoop tracks={others}>{() => <ParticipantTile />}</TrackLoop>
            </div>
          </Show>
        </Stage>
      )}
    </Show>
  );
}

const Grid = styled("div", {
  base: {
    display: "grid",
    gap: "var(--gap-md)",
    padding: "var(--gap-sm)",
    height: "100%",
    gridAutoRows: "minmax(0, 1fr)",
  },
});

const Cell = styled("div", {
  base: {
    minWidth: 0,
    minHeight: 0,
    display: "grid",
    placeItems: "center",
    containerType: "size",

    "& > *": {
      width: "min(100cqw, calc(100cqh * 16 / 9))",
    },
  },
});

const Stage = styled("div", {
  base: {
    height: "100%",
    display: "flex",
    flexDirection: "column",
    gap: "var(--gap-md)",
    padding: "var(--gap-sm)",

    "& .main": {
      position: "relative",
      flex: 1,
      minHeight: 0,
      display: "grid",
      placeItems: "center",
      containerType: "size",

      "& > :first-child": {
        width: "min(100cqw, calc(100cqh * 16 / 9))",
      },
    },

    "& .back": {
      position: "absolute",
      top: "var(--gap-md)",
      right: "var(--gap-md)",
      zIndex: 20,
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "#fff",
      background: "rgba(0,0,0,0.55)",
      opacity: 0,
      transition: "opacity 0.2s ease",
    },

    "& .main:hover .back": { opacity: 1 },

    "& .strip": {
      flexShrink: 0,
      height: "96px",
      display: "flex",
      justifyContent: "center",
      gap: "var(--gap-sm)",
      overflowX: "auto",

      "& > *": {
        height: "100%",
        flexShrink: 0,
      },
    },
  },
});

/**
 * Individual participant tile
 */
function ParticipantTile() {
  const track = useTrackRefContext();

  return (
    <Switch fallback={<UserTile />}>
      <Match when={track.source === Track.Source.ScreenShare}>
        <ScreenshareTile />
      </Match>
    </Switch>
  );
}

/**
 * Hook: auto-hide overlay after mouse idle (for fullscreen mode)
 */
function useFullscreenAutoHide(containerRef: () => HTMLDivElement | undefined) {
  const [showOverlay, setShowOverlay] = createSignal(true);
  let hideTimer: ReturnType<typeof setTimeout> | undefined;

  const HIDE_DELAY = 2500; // ms of inactivity before hiding

  const resetTimer = () => {
    setShowOverlay(true);
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(() => setShowOverlay(false), HIDE_DELAY);
  };

  createEffect(() => {
    const el = containerRef();
    if (!el) return;

    const onMove = () => {
      if (document.fullscreenElement === el) {
        resetTimer();
      }
    };

    const onFsChange = () => {
      if (document.fullscreenElement === el) {
        // Entered fullscreen — start auto-hide
        resetTimer();
      } else {
        // Exited fullscreen — always show
        if (hideTimer) clearTimeout(hideTimer);
        setShowOverlay(true);
      }
    };

    el.addEventListener("mousemove", onMove);
    el.addEventListener("mousedown", onMove);
    document.addEventListener("fullscreenchange", onFsChange);

    onCleanup(() => {
      el.removeEventListener("mousemove", onMove);
      el.removeEventListener("mousedown", onMove);
      document.removeEventListener("fullscreenchange", onFsChange);
      if (hideTimer) clearTimeout(hideTimer);
    });
  });

  return showOverlay;
}

/**
 * Lightweight chat panel for fullscreen mode
 */
function FullscreenChat(props: { channel: Channel }) {
  const client = useClient();
  const [messages, setMessages] = createSignal<MessageInterface[]>([]);
  const [content, setContent] = createSignal("");
  let listRef: HTMLDivElement | undefined;

  createEffect(() => {
    // Fetch initial messages
    props.channel.fetchMessagesWithUsers({ limit: 50 }).then((res: { messages: MessageInterface[] }) => {
      setMessages(res.messages.reverse());
      setTimeout(() => listRef?.scrollTo({ top: listRef.scrollHeight, behavior: "instant" }));
    });

    // Listen for new messages
    const onMessage = (msg: MessageInterface) => {
      if (msg.channelId === props.channel.id) {
        setMessages((prev: MessageInterface[]) => [...prev, msg]);
        setTimeout(() => listRef?.scrollTo({ top: listRef.scrollHeight, behavior: "smooth" }));
      }
    };

    client().addListener("messageCreate", onMessage);
    onCleanup(() => client().removeListener("messageCreate", onMessage));
  });

  const send = (e: SubmitEvent) => {
    e.preventDefault();
    if (!content().trim()) return;
    props.channel.sendMessage(content().trim());
    setContent("");
  };

  return (
    <ChatContainer onClick={(e: MouseEvent) => e.stopPropagation()}>
      <ChatHeader>
        <Symbol size={20}>chat</Symbol>
        <ChatTitle>{props.channel.name || "Channel Chat"}</ChatTitle>
      </ChatHeader>
      <MessageList ref={listRef}>
        <For each={messages()}>
          {(msg: MessageInterface) => (
            <MessageItem>
              <MessageAuthor>{msg.author?.username}: </MessageAuthor>
              <MessageContent>
                <Markdown content={msg.content || ""} />
              </MessageContent>
            </MessageItem>
          )}
        </For>
      </MessageList>
      <ChatInputForm onSubmit={send}>
        <ChatInput
          placeholder="Send a message..."
          value={content()}
          onInput={(e: InputEvent & { currentTarget: HTMLInputElement }) => setContent(e.currentTarget.value)}
        />
        <IconButton type="submit" variant="standard" size="sm">
          <Symbol>send</Symbol>
        </IconButton>
      </ChatInputForm>
    </ChatContainer>
  );
}

const ChatContainer = styled("div", {
  base: {
    width: "320px",
    height: "100%",
    background: "rgba(0, 0, 0, 0.8)",
    borderLeft: "1px solid rgba(255, 255, 255, 0.1)",
    display: "flex",
    flexDirection: "column",
    zIndex: 30,
    backdropFilter: "blur(10px)",
  },
});

const ChatHeader = styled("div", {
  base: {
    padding: "var(--gap-md)",
    borderBottom: "1px solid rgba(255, 255, 255, 0.1)",
    display: "flex",
    alignItems: "center",
    gap: "var(--gap-sm)",
    color: "rgba(255, 255, 255, 0.9)",
  },
});

const ChatTitle = styled("div", {
  base: {
    fontWeight: 600,
    fontSize: "14px",
  },
});

const MessageList = styled("div", {
  base: {
    flexGrow: 1,
    overflowY: "auto",
    padding: "var(--gap-md)",
    display: "flex",
    flexDirection: "column",
    gap: "var(--gap-sm)",
    paddingBottom: "80px",
  },
});

const MessageItem = styled("div", {
  base: {
    fontSize: "13px",
    lineHeight: "1.4",
  },
});

const MessageAuthor = styled("span", {
  base: {
    fontWeight: "bold",
    color: "var(--md-sys-color-primary)",
  },
});

const MessageContent = styled("span", {
  base: {
    color: "#eee",
    "& p": { display: "inline" },
  },
});

const ChatInputForm = styled("form", {
  base: {
    padding: "var(--gap-md)",
    borderTop: "1px solid rgba(255, 255, 255, 0.1)",
    display: "flex",
    gap: "var(--gap-sm)",
  },
});

const ChatInput = styled("input", {
  base: {
    flexGrow: 1,
    background: "rgba(255, 255, 255, 0.05)",
    border: "none",
    borderRadius: "var(--borderRadius-md)",
    padding: "8px 12px",
    color: "#fff",
    fontSize: "13px",
    outline: "none",
    "&:focus": {
      background: "rgba(255, 255, 255, 0.1)",
    },
  },
});

/**
 * Shown when the track source is a camera or placeholder
 */
function UserTile() {
  const participant = useEnsureParticipant();
  const track = useMaybeTrackRefContext();
  const voice = useVoice();
  const { t } = useLingui();

  const isMuted = useIsMuted({
    participant,
    source: Track.Source.Microphone,
  });

  const isVideoMuted = useIsMuted({
    participant,
    source: Track.Source.Camera,
  });

  const isSpeaking = useIsSpeaking(participant);

  const user = useUser(participant.identity);

  let videoRef: HTMLDivElement | undefined;
  const [isFullscreen, setIsFullscreen] = createSignal(false);
  const [isChatOpen, setIsChatOpen] = createSignal(false);

  const showOverlay = useFullscreenAutoHide(() => videoRef);

  createEffect(() => {
    const handleFullscreenChange = () => {
      const isFs = document.fullscreenElement === videoRef;
      setIsFullscreen(isFs);
      if (!isFs) setIsChatOpen(false);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    onCleanup(() => document.removeEventListener("fullscreenchange", handleFullscreenChange));

    if (isVideoMuted() && document.fullscreenElement === videoRef) {
      document.exitFullscreen();
    }
  });

  createEffect(() => {
    if (isLocal(participant)) {
      const video = videoRef?.querySelector("video");
      if (video) {
        if (voice.previewPaused()) {
          video.pause();
        } else {
          video.play().catch(() => {});
        }
      }
    }
  });

  function toggleFullscreen(e: Event) {
    if ((e.target as HTMLElement).closest('.controls-container') || (e.target as HTMLElement).closest('.top-controls')) return;
    e.stopPropagation();

    if (!videoRef || !isTrackReference(track) || isVideoMuted()) return;
    if (!document.fullscreenElement) {
      videoRef.requestFullscreen();
    } else {
      document.exitFullscreen();
    }
  }

  return (
    <div
      ref={videoRef}
      class={tile({
        speaking: isSpeaking(),
        fullscreen: isFullscreen(),
      }) + " group"}
      onClick={(e) => {
        if (document.fullscreenElement) return;
        e.stopPropagation();
        if (track) toggleFocus(trackKey(track));
      }}
      onDblClick={toggleFullscreen}
      style={{ 
        cursor: isFullscreen() ? (showOverlay() ? "default" : "none") : "pointer",
        display: isFullscreen() && isChatOpen() ? "flex" : "grid"
      }}
      use:floating={{
        contextMenu: () => (
          <UserContextMenu user={user().user!} member={user().member} inVoice />
        ),
      }}
    >
      <div style={{ 
        position: "relative", 
        flex: isFullscreen() && isChatOpen() ? "1" : "unset",
        display: "grid",
        "grid-area": isFullscreen() && isChatOpen() ? "unset" : "1/1",
        width: "100%",
        height: "100%",
        overflow: "hidden"
      }}>
        <Switch
          fallback={
            <AvatarOnly data-speaking={isSpeaking() ? "" : undefined}>
              <Show when={user().avatar}>
                <div class="backdrop" style={{ "background-image": `url("${user().avatar}")` }} />
              </Show>
              <div class="ring">
                <Avatar
                  src={user().avatar}
                  fallback={user().username}
                  size={64}
                  interactive={false}
                  frame={frameFor(participant.identity)}
                />
              </div>
            </AvatarOnly>
          }
        >
          <Match when={isTrackReference(track) && !isVideoMuted()}>
            <VideoTrack
              style={{
                "grid-area": "1/1",
                "object-fit": "contain",
                width: "100%",
                height: "100%",
                "will-change": "auto",
                ...(isLocal(participant) && track.source === Track.Source.Camera
                  ? { transform: "scaleX(-1)" }
                  : {}),
                opacity: isLocal(participant) && voice.previewPaused() ? 0.3 : 1,
                transition: "opacity 0.3s ease",
              }}
              trackRef={track as TrackReference}
              manageSubscription={true}
            />
            <Show when={isLocal(participant) && voice.previewPaused()}>
              <PausedOverlay>
                <PausedIcon>
                  <Symbol size={48}>pause</Symbol>
                </PausedIcon>
                <PausedText>{t`Preview Paused`}</PausedText>
                <PausedSubtext>{t`Saving resources`}</PausedSubtext>
              </PausedOverlay>
            </Show>
          </Match>
        </Switch>

        <Overlay
          showOnHover
          style={{
            opacity: isFullscreen() ? (showOverlay() ? 1 : 0) : undefined,
            "pointer-events": isFullscreen() && !showOverlay() ? "none" : undefined,
          }}
        >
          <OverlayInner>
            <OverflowingText>
              <NameGlow userId={participant.identity}>{user().username}</NameGlow>
            </OverflowingText>
            <VoiceStatefulUserIcons
              userId={participant.identity}
              muted={isMuted()}
            />
            <Show when={isTrackReference(track) && !isVideoMuted()}>
              <FullscreenButtonIcon onClick={toggleFullscreen}>
                <Symbol size={22}>{isFullscreen() ? "fullscreen_exit" : "fullscreen"}</Symbol>
              </FullscreenButtonIcon>
            </Show>
          </OverlayInner>
        </Overlay>

        <Show when={isFullscreen()}>
          <div 
            class="top-controls"
            style={{
              position: "absolute",
              top: "var(--gap-md)",
              right: "var(--gap-md)",
              zIndex: 40,
              opacity: showOverlay() ? 1 : 0,
              transition: "opacity 0.3s ease",
            }}
          >
            <IconButton 
              variant="standard" 
              size="sm" 
              onPress={() => setIsChatOpen(!isChatOpen())}
              style={{ background: isChatOpen() ? "var(--md-sys-color-primary)" : "rgba(0,0,0,0.5)", color: "#fff" }}
            >
              <Symbol>{isChatOpen() ? "chat_bubble" : "chat"}</Symbol>
            </IconButton>
          </div>
          
          <div
            class="controls-container"
            style={{
              position: "absolute",
              bottom: "60px",
              left: "50%",
              transform: "translateX(-50%)",
              "z-index": 20,
              opacity: showOverlay() ? 1 : 0,
              transition: "opacity 0.3s ease",
              "pointer-events": showOverlay() ? "auto" : "none",
            }}
          >
            <VoiceCallCardActions size="sm" />
          </div>
        </Show>
      </div>

      <Show when={isFullscreen() && isChatOpen() && voice.channel()}>
        <FullscreenChat channel={voice.channel()!} />
      </Show>
    </div>
  );
}

const AvatarOnly = styled("div", {
  base: {
    position: "relative",
    gridArea: "1/1",
    display: "grid",
    placeItems: "center",
    overflow: "hidden",

    "& .backdrop": {
      position: "absolute",
      inset: "-20%",
      backgroundSize: "cover",
      backgroundPosition: "center",
      filter: "blur(28px) saturate(1.4)",
      opacity: 0.32,
      transform: "scale(1.1)",
      pointerEvents: "none",
    },

    "& .ring": {
      position: "relative",
      display: "inline-flex",
      borderRadius: "50%",
      transition: "box-shadow 0.25s ease, transform 0.25s cubic-bezier(.34,1.56,.64,1)",
    },

    "&[data-speaking] .ring": {
      transform: "scale(1.04)",
      boxShadow:
        "0 0 0 3px var(--md-sys-color-primary), 0 0 22px 4px color-mix(in srgb, var(--md-sys-color-primary) 50%, transparent)",
    },
  },
});

/**
 * Shown when the track source is a screenshare
 */
function ScreenshareTile() {
  const participant = useEnsureParticipant();
  const track = useMaybeTrackRefContext();
  const user = useUser(participant.identity);
  const voice = useVoice();
  const { t } = useLingui();

  const isMuted = useIsMuted({
    participant,
    source: Track.Source.ScreenShareAudio,
  });

  // Auto-pause: local user's own screenshare preview is always paused
  const isOwnShare = () => isLocal(participant);

  let videoRef: HTMLDivElement | undefined;
  const [isFullscreen, setIsFullscreen] = createSignal(false);
  const [isChatOpen, setIsChatOpen] = createSignal(false);

  const showOverlay = useFullscreenAutoHide(() => videoRef);

  createEffect(() => {
    const handleFullscreenChange = () => {
      const isFs = document.fullscreenElement === videoRef;
      setIsFullscreen(isFs);
      if (!isFs) setIsChatOpen(false);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    onCleanup(() => document.removeEventListener("fullscreenchange", handleFullscreenChange));
  });

  // Auto-pause the local video element to save resources
  createEffect(() => {
    if (isOwnShare()) {
      const video = videoRef?.querySelector("video");
      if (video) {
        video.pause();
      }
    }
  });

  const toggleFullscreen = (e: Event) => {
    if ((e.target as HTMLElement).closest('.controls-container') || (e.target as HTMLElement).closest('.top-controls')) return;
    e.stopPropagation();
    // Don't allow fullscreen for own paused preview
    if (isOwnShare()) return;
    if (!videoRef) return;
    if (!isTrackReference(track)) return;
    if (!document.fullscreenElement) {
      videoRef.requestFullscreen();
    } else {
      document.exitFullscreen();
    }
  };

  return (
    <div
      ref={videoRef}
      class={tile({ fullscreen: isFullscreen() }) + " group"}
      onClick={(e) => {
        if (document.fullscreenElement) return;
        e.stopPropagation();
        if (track) toggleFocus(trackKey(track));
      }}
      onDblClick={toggleFullscreen}
      style={{ 
        cursor: isOwnShare() ? "default" : isFullscreen() ? (showOverlay() ? "default" : "none") : "pointer",
        display: isFullscreen() && isChatOpen() ? "flex" : "grid"
      }}
    >
      <div style={{ 
        position: "relative", 
        flex: isFullscreen() && isChatOpen() ? "1" : "unset",
        display: "grid",
        "grid-area": isFullscreen() && isChatOpen() ? "unset" : "1/1",
        width: "100%",
        height: "100%",
        overflow: "hidden"
      }}>
        <div
          class={css({
            position: "absolute",
            top: "var(--gap-md)",
            left: "var(--gap-md)",
            background: "var(--md-sys-color-error)",
            color: "var(--md-sys-color-on-error)",
            padding: "2px 6px",
            borderRadius: "4px",
            fontSize: "10px",
            fontWeight: "bold",
            zIndex: 15,
            display: "flex",
            alignItems: "center",
            gap: "4px",
            textTransform: "uppercase",
            boxShadow: "0 2px 4px rgba(0,0,0,0.3)",
            opacity: isFullscreen() ? (showOverlay() ? 1 : 0) : 1,
            transition: "opacity 0.3s ease",
          })}
        >
          <div
            class={css({
              width: "6px",
              height: "6px",
              borderRadius: "50%",
              background: "currentColor",
              animation: "pulse 1.5s infinite",
            })}
          />
          {t`LIVE`}
        </div>

        <Show when={!isOwnShare()}>
          {/* Remote user's screenshare: render live */}
          <VideoTrack
            style={{
              "grid-area": "1/1",
              "object-fit": "contain",
              width: "100%",
              height: "100%",
              "will-change": "auto",
            }}
            trackRef={track as TrackReference}
            manageSubscription={true}
          />
        </Show>

        <Show when={isOwnShare()}>
          {/* Own screenshare: auto-paused, show static overlay */}
          <VideoTrack
            style={{
              "grid-area": "1/1",
              "object-fit": "contain",
              width: "100%",
              height: "100%",
              "will-change": "auto",
              opacity: 0,
            }}
            trackRef={track as TrackReference}
            manageSubscription={false}
          />
          <PausedOverlay>
            <PausedIcon>
              <Symbol size={48}>screen_share</Symbol>
            </PausedIcon>
            <PausedText>{t`You are sharing your screen`}</PausedText>
            <PausedSubtext>{t`Preview paused to save resources`}</PausedSubtext>
          </PausedOverlay>
        </Show>

        <Overlay
          showOnHover={!isOwnShare()}
          style={{
            opacity: isOwnShare() ? 1 : isFullscreen() ? (showOverlay() ? 1 : 0) : undefined,
            "pointer-events": isFullscreen() && !showOverlay() ? "none" : undefined,
          }}
        >
          <OverlayInner>
            <OverflowingText>
              <NameGlow userId={participant.identity}>{user().username}</NameGlow>
            </OverflowingText>
            <Show when={isMuted()}>
              <Symbol size={18}>no_sound</Symbol>
            </Show>
            <Show when={!isOwnShare()}>
              <FullscreenButtonIcon onClick={toggleFullscreen}>
                <Symbol size={22}>{isFullscreen() ? "fullscreen_exit" : "fullscreen"}</Symbol>
              </FullscreenButtonIcon>
            </Show>
          </OverlayInner>
        </Overlay>

        <Show when={isFullscreen()}>
          <div 
            class="top-controls"
            style={{
              position: "absolute",
              top: "var(--gap-md)",
              right: "var(--gap-md)",
              zIndex: 40,
              opacity: showOverlay() ? 1 : 0,
              transition: "opacity 0.3s ease",
            }}
          >
            <IconButton 
              variant="standard" 
              size="sm" 
              onPress={() => setIsChatOpen(!isChatOpen())}
              style={{ background: isChatOpen() ? "var(--md-sys-color-primary)" : "rgba(0,0,0,0.5)", color: "#fff" }}
            >
              <Symbol>{isChatOpen() ? "chat_bubble" : "chat"}</Symbol>
            </IconButton>
          </div>

          <div
            class="controls-container"
            style={{
              position: "absolute",
              bottom: "60px",
              left: "50%",
              transform: "translateX(-50%)",
              "z-index": 20,
              opacity: showOverlay() ? 1 : 0,
              transition: "opacity 0.3s ease",
              "pointer-events": showOverlay() ? "auto" : "none",
            }}
          >
            <VoiceCallCardActions size="sm" />
          </div>
        </Show>
      </div>

      <Show when={isFullscreen() && isChatOpen() && voice.channel()}>
        <FullscreenChat channel={voice.channel()!} />
      </Show>
    </div>
  );
}

const tile = cva({
  base: {
    display: "grid",
    aspectRatio: "16/9",
    borderRadius: "var(--borderRadius-lg)",
    position: "relative",

    color: "#fff",
    background: "#0002",

    overflow: "hidden",
    outlineWidth: "3px",
    outlineStyle: "solid",
    outlineOffset: "-3px",
    outlineColor: "transparent",
    transition: "outline-color 0.3s ease",
  },
  variants: {
    speaking: {
      true: {
        outlineColor: "var(--md-sys-color-primary)",
      },
    },
    fullscreen: {
      true: {
        borderRadius: 0,
        aspectRatio: "unset",
        width: "100%",
        height: "100%",
        background: "#000",
      },
    },
  },
});

const Overlay = styled("div", {
  base: {
    minWidth: 0,
    gridArea: "1/1",
    position: "absolute",
    bottom: 0, left: 0, right: 0,
    height: "50%",
    background: "linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0) 100%)",

    padding: "var(--gap-md) var(--gap-lg)",

    opacity: 1,
    display: "flex",
    alignItems: "end",
    flexDirection: "row",

    transition: "opacity 0.3s ease",
    transitionTimingFunction: "ease",
    pointerEvents: "none",
    zIndex: 10,
  },
  variants: {
    showOnHover: {
      true: {
        opacity: 0,

        _groupHover: {
          opacity: 1,
        },
      },
      false: {
        opacity: 1,
      },
    },
  },
  defaultVariants: {
    showOnHover: false,
  },
});

const OverlayInner = styled("div", {
  base: {
    minWidth: 0,
    width: "100%",

    display: "flex",
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    pointerEvents: "auto",
    
    textShadow: "0px 1px 3px rgba(0,0,0,1)", 
    fontWeight: 600,

    _first: {
      flexGrow: 1,
    },
  },
});

const FullscreenButtonIcon = styled("div", {
  base: {
    display: "inline-flex",
    transition: "transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), color 0.2s, opacity 0.2s",
    opacity: 0.85,
    cursor: "pointer",
    
    _hover: {
      transform: "scale(1.3) translateY(-2px)",
      opacity: 1,
      color: "var(--md-sys-color-primary)",
      filter: "drop-shadow(0px 2px 4px rgba(0,0,0,0.5))",
    },
    
    _active: {
      transform: "scale(0.9)",
    }
  }
});

const PausedOverlay = styled("div", {
  base: {
    gridArea: "1/1",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 5,
    background: "rgba(0,0,0,0.4)",
    backdropFilter: "blur(4px)",
    color: "#fff",
    textAlign: "center",
  }
});

const PausedIcon = styled("div", {
  base: {
    width: "40px",
    height: "40px",
    borderRadius: "50%",
    background: "rgba(255,255,255,0.1)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: "8px",
    border: "2px solid rgba(255,255,255,0.2)",
  }
});

const PausedText = styled("div", {
  base: {
    fontSize: "14px",
    fontWeight: "bold",
    textShadow: "0 2px 4px rgba(0,0,0,0.5)",
  }
});

const PausedSubtext = styled("div", {
  base: {
    fontSize: "11px",
    opacity: 0.7,
    marginTop: "2px",
    textShadow: "0 1px 2px rgba(0,0,0,0.5)",
  }
});
