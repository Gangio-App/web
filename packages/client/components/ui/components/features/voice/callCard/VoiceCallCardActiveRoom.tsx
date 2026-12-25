import { createEffect, createMemo, Match, Show, Switch, createSignal, onCleanup, For, lazy, Suspense } from "solid-js";

/** The 3D voice room (three.js), loaded only when someone opens it */
const VoiceRoom = lazy(() => import("@revolt/rtc/room/VoiceRoom"));
/** Chess in the call */
const ChessStage = lazy(() => import("@revolt/rtc/chess/ChessStage"));

/**
 * Grid or room. Every call starts on the grid; the room only opens when you
 * ask for it, and stays open while you're in this call.
 */
let roomViewCall: string | undefined;
import { useLingui } from "@lingui-solid/solid/macro";
import {
  isTrackReference,
  TrackLoop,
  TrackReference,
  TrackRefContext,
  useEnsureParticipant,
  useIsMuted,
  useIsSpeaking,
  useMaybeRoomContext,
  useMaybeTrackRefContext,
  useTrackRefContext,
  useTracks,
  VideoTrack,
} from "solid-livekit-components";

import { type Participant, type RemoteTrackPublication, RoomEvent, Track } from "livekit-client";
import { isLocal, type TrackReferenceOrPlaceholder } from "@livekit/components-core";
import { css, cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { DraftMessages, Messages, StreamContextMenu, UserContextMenu } from "@revolt/app";
import { frameFor } from "@revolt/common/lib/gangio";
import { outgoing } from "@revolt/rtc/ringing";
import { useClient } from "@revolt/client";
import { chessLive } from "@revolt/rtc/chess/live";
import { useState } from "@revolt/state";
import { useUser } from "@revolt/markdown/users";
import { InRoom, useVoice } from "@revolt/rtc";
import { roomView, setRoomView } from "@revolt/rtc/room/view";
import { activityFor, setMyActivity } from "@revolt/common/lib/gangio";
import { Avatar, IconButton } from "@revolt/ui/components/design";
import { Tooltip } from "../../../floating/Tooltip";
import { TypingIndicator } from "../../messaging/composition/TypingIndicator";
import { OverflowingText } from "@revolt/ui/components/utils";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { NameGlow } from "../../legacy/Username";
import { VoiceStatefulUserIcons } from "../VoiceStatefulUserIcons";
import { WatchTogether } from "../WatchTogether";

import { VoiceCallCardActions } from "./VoiceCallCardActions";
import { VoiceCallCardStatus } from "./VoiceCallCardStatus";
import { CallingStage } from "./CallingStage";
import type { StageChat } from "./VoiceCallCard";

import { Channel } from "stoat.js";

const MessageComposition = lazy(() =>
  import("../../../../../../src/interface/channels/text/Composition").then((m) => ({
    default: m.MessageComposition,
  })),
);

const WATCH_TOPIC = "gangio.watch";
const watchEnc = new TextEncoder();
const watchDec = new TextDecoder();

const [stoppedStreams, setStoppedStreams] = createSignal<Record<string, boolean>>({});
const [streamWatchers, setStreamWatchers] = createSignal<Record<string, string[]>>({});

function setStreamWatcherState(streamer: string, watcher: string, watching: boolean) {
  setStreamWatchers((prev) => {
    const cur = prev[streamer] ?? [];
    const has = cur.includes(watcher);
    if (watching && has) return prev;
    if (!watching && !has) return prev;
    const nextList = watching ? [...cur, watcher] : cur.filter((id) => id !== watcher);
    return { ...prev, [streamer]: nextList };
  });
}

function removeWatcherEverywhere(watcher: string) {
  setStreamWatchers((prev) => {
    let changed = false;
    const next: Record<string, string[]> = {};
    for (const [streamer, list] of Object.entries(prev)) {
      if (list.includes(watcher)) {
        next[streamer] = list.filter((id) => id !== watcher);
        changed = true;
      } else {
        next[streamer] = list;
      }
    }
    return changed ? next : prev;
  });
}

function clearStreamState(streamer: string) {
  setStreamWatchers((prev) => {
    if (!(streamer in prev)) return prev;
    const next = { ...prev };
    delete next[streamer];
    return next;
  });
  setStoppedStreams((prev) => {
    if (!(streamer in prev)) return prev;
    const next = { ...prev };
    delete next[streamer];
    return next;
  });
}

function publishWatchPacket(
  room: { localParticipant: { publishData: (d: Uint8Array, o: { reliable: boolean; topic: string }) => Promise<void> } } | undefined,
  packet: { streamer?: string; watching?: boolean; hello?: boolean },
) {
  if (!room) return;
  try {
    void room.localParticipant
      .publishData(watchEnc.encode(JSON.stringify(packet)), { reliable: true, topic: WATCH_TOPIC })
      .catch(() => {});
  } catch {
    // ignore while disconnected
  }
}

/**
 * Call stage with a shared bottom bar for chat, controls and room view.
 */
export function VoiceCallCardActiveRoom(props: { channel?: Channel; chat?: StageChat }) {
  const voice = useVoice();
  const { t } = useLingui();
  const channel = () => props.channel ?? voice.channel();
  // nobody picked up yet: show who you're calling, unless you're showing something yourself
  const calling = () =>
    !!outgoing() && outgoing()?.channelId === channel()?.id && !voice.video() && !voice.screenshare();
  const [watchOpen, setWatchOpen] = createSignal(false);
  const [chessOpen, setChessOpen] = createSignal(false);
  const [watching, setWatching] = createSignal(false);
  const [roomScreen, setRoomScreen] = createSignal<HTMLElement>();
  // a new call starts on the grid
  createEffect(() => {
    const id = voice.channel()?.id;
    if (id !== roomViewCall) {
      roomViewCall = id;
      setRoomView(false);

    }
  });
  const client = useClient();
  const state = useState();
  const selfId = () => client().user?.id;

  // presence: "Playing 3D Room" while we're in it, unless a share already says what we're doing
  const ROOM_ACTIVITY = "3D Room";
  createEffect(() => {
    const inRoom = roomView() && !!voice.channel();
    const token = state.auth.getSession()?.token;
    const mine = activityFor(selfId() ?? "", selfId());
    if (inRoom && !mine) setMyActivity(token, { kind: "playing", text: ROOM_ACTIVITY });
    else if (!inRoom && mine?.text === ROOM_ACTIVITY) setMyActivity(token, null);
  });
  onCleanup(() => {
    if (activityFor(selfId() ?? "", selfId())?.text === ROOM_ACTIVITY) setMyActivity(state.auth.getSession()?.token, null);
  });

  // chess games of this channel, followed for the whole call so challenges arrive
  const chess = createMemo(() => {
    const id = channel()?.id;
    if (!id) return;
    const live = chessLive(id, () => state.auth.getSession()?.token);
    onCleanup(() => live.close());
    return live;
  });
  const challenges = () =>
    Object.values(chess()?.games() ?? {}).filter((g) => g.status === "pending" && g.opponent === selfId());
  const myTurn = () =>
    Object.values(chess()?.games() ?? {}).some((g) => {
      if (g.status !== "active") return false;
      const turn = g.fen.split(" ")[1] === "w" ? g.white : g.black;
      return turn === selfId();
    });
  const chessName = (id: string | null) => {
    if (!id) return "…";
    const server = channel()?.server;
    const member = server ? client().serverMembers.getByKey({ server: server.id, user: id }) : undefined;
    const user = client().users.get(id);
    return member?.displayName ?? user?.displayName ?? user?.username ?? "…";
  };

  const [idle, setIdle] = createSignal(false);
  let hide: ReturnType<typeof setTimeout>;
  const wake = () => {
    clearTimeout(hide);
    setIdle(false);
    hide = setTimeout(() => setIdle(true), 2600);
  };
  wake();
  onCleanup(() => clearTimeout(hide));

  return (
    <Room data-call-room="" data-chess={chessOpen() ? "" : undefined} data-idle={idle() ? "" : undefined}
      data-spatial={roomView() && !chessOpen() ? "" : undefined}
      onPointerMove={wake} onPointerDown={wake} onKeyDown={wake} onFocusIn={wake}>


      <Show when={channel()}>
        {(c) => (
          <WatchTogether
            channelId={c().id}
            open={watchOpen()}
            onClose={() => setWatchOpen(false)}
            target={roomView() && !chessOpen() ? roomScreen() : undefined}
            onActive={setWatching}
          />
        )}
      </Show>

      <Area data-call-stage="">
        <Show when={!chessOpen() && challenges()[0]}>
          {(g) => (
            <ChessInvite>
              <Symbol size={20}>chess</Symbol>
              <span>{t`${chessName(g().challenger)} challenged you to chess`}</span>
              <button type="button" onClick={() => setChessOpen(true)}>
                {t`Open the board`}
              </button>
            </ChessInvite>
          )}
        </Show>
        <Show
          when={chessOpen() && channel() && chess()}
          fallback={
        <Show
          when={roomView() && channel()?.server && channel()}
          fallback={
            <InRoom>
              <Show
                when={calling() ? channel() : undefined}
                fallback={<Participants />}
              >
                {(c) => <CallingStage channel={c()} />}
              </Show>
            </InRoom>
          }
        >
          {(c) => (
            <Suspense>
              <VoiceRoom channel={c()} watching={watching()} onScreen={setRoomScreen} />
            </Suspense>
          )}
        </Show>
          }
        >
          {(live) => (
            <Suspense>
              <ChessStage channel={channel()!} live={live()} />
            </Suspense>
          )}
        </Show>
      </Area>

      <footer data-call-footer="" data-hud="">
        <div class="call-start">
        <Show when={props.chat}>
          {(chat) => (
            <PillButton
              type="button"
              data-on={chat().open() ? "" : undefined}
              title={chat().open() ? t`Hide chat` : t`Show chat`}
              onClick={() => chat().toggle()}
            >
              <Symbol size={18}>{chat().open() ? "right_panel_close" : "chat"}</Symbol>
              <Show when={chat().unread?.()}>
                <span class="dot" />
              </Show>
            </PillButton>
          )}
        </Show>

          <VoiceCallCardStatus channel={props.channel} />
        </div>
        <Controls data-dock="">
        <VoiceCallCardActions
          size="sm"
          extra={
            <Show when={channel()}>
              <GamesButton
                chess={chessOpen()}
                watch={watchOpen() || watching()}
                attention={!chessOpen() && (challenges().length > 0 || myTurn())}
                onChess={() => { setWatchOpen(false); setChessOpen(!chessOpen()); }}
                onWatch={() => { setChessOpen(false); if (watching()) setRoomView(false); else setWatchOpen(!watchOpen()); }}
              />
            </Show>
          }
        />
        </Controls>
        <div class="call-end">
          <Show when={channel()?.server}>
            <button type="button" class="view-mode" aria-pressed={roomView() && !chessOpen()}
              title={chessOpen() || roomView() ? t`Back to grid` : t`Enter 3D Room`}
              onClick={() => {
                if (chessOpen()) { setChessOpen(false); setRoomView(false); }
                else setRoomView(!roomView());
              }}>
              <Symbol size={20}>{roomView() || chessOpen() ? "grid_view" : "view_in_ar"}</Symbol>
              <span class="view-label">{roomView() || chessOpen() ? t`Grid` : t`3D Room`}</span>
            </button>
          </Show>
        </div>
      </footer>
    </Room>
  );
}

const Room = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    display: "flex",
    flexDirection: "column",
    gap: "var(--gap-sm)",
    padding: "var(--gap-md)",
  },
});

const PillButton = styled("button", {
  base: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    width: "36px",
    height: "36px",
    border: "none",
    borderRadius: "999px",
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    transition: "background 0.15s, color 0.15s",
    _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
    "&[data-on]": { color: "var(--md-sys-color-on-primary)", background: "var(--md-sys-color-primary)" },
    "& .dot": {
      position: "absolute",
      top: "5px",
      right: "5px",
      width: "8px",
      height: "8px",
      borderRadius: "50%",
      background: "#e5484d",
      boxShadow: "0 0 0 2px var(--md-sys-color-surface-container-high)",
    },
  },
});

function GamesButton(props: {
  chess: boolean;
  watch: boolean;
  attention: boolean;
  onChess: () => void;
  onWatch: () => void;
}) {
  const { t } = useLingui();
  return (
    <>
      <div style={{position:"relative"}} data-active={props.chess ? "" : undefined}>
        <IconButton size="sm" variant={props.chess ? "filled" : "tonal"}
          aria-label={t`Chess`} aria-pressed={props.chess} onPress={props.onChess}
          use:floating={{ tooltip: { placement: "top", content: props.chess ? t`Close chess` : t`Chess` } }}>
          <Symbol>chess</Symbol>
        </IconButton>
        <Show when={props.attention}>
          <span style={{position:"absolute",top:"3px",right:"3px",width:"9px",height:"9px","border-radius":"50%",background:"#e5484d","pointer-events":"none"}} />
        </Show>
      </div>
      <div data-active={props.watch ? "" : undefined}>
        <IconButton size="sm" variant={props.watch ? "filled" : "tonal"}
          aria-label={t`Watch together`} aria-pressed={props.watch} onPress={props.onWatch}
          use:floating={{ tooltip: { placement: "top", content: t`Watch together` } }}>
          <Symbol>smart_display</Symbol>
        </IconButton>
      </div>
    </>
  );
}

const ChessInvite = styled("div", {
  base: {
    position: "absolute",
    top: "8px",
    left: "50%",
    transform: "translateX(-50%)",
    zIndex: 5,
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "6px 6px 6px 14px",
    borderRadius: "999px",
    fontSize: "13.5px",
    fontWeight: 700,
    whiteSpace: "nowrap",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 10px 30px -10px rgba(0, 0, 0, 0.5)",
    animation: "gangioPopIn 0.3s cubic-bezier(.34,1.56,.64,1)",
    "& > .material-symbols-outlined": { color: "var(--md-sys-color-primary)" },
    "& button": {
      height: "30px",
      padding: "0 14px",
      border: "none",
      borderRadius: "999px",
      cursor: "pointer",
      font: "inherit",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
  },
});

const Area = styled("div", {
  base: {
    position: "relative",
    flex: 1,
    minHeight: 0,
  },
});

const Controls = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "var(--gap-sm)",
  },
});

/**
 * Which tile is on the stage.
 * undefined = automatic (first remote screen share), null = grid chosen by the user
 */
const [focusChoice, setFocusChoice] = createSignal<string | null | undefined>();
const [stageOn, setStageOn] = createSignal(false);

/**
 * Whether a tile is currently shown on the stage
 */
export const stageActive = stageOn;

function trackKey(ref: { participant: { identity: string }; source: Track.Source }) {
  return `${ref.participant.identity}:${ref.source}`;
}

/** Same participant, source and published track (a restarted share is a new track) */
function sameTrack(a: TrackReferenceOrPlaceholder, b: TrackReferenceOrPlaceholder) {
  return trackKey(a) === trackKey(b) && a.publication?.trackSid === b.publication?.trackSid;
}

let stageKeyNow: string | undefined;

/**
 * Toggle a tile on the stage
 */
function toggleFocus(key: string) {
  setFocusChoice((current) =>
    current === key || (current === undefined && stageKeyNow === key) ? null : key,
  );
}

const GAP = 12;

/**
 * Largest 16:9 tile size that fits `count` tiles into the element
 */
function useFit(count: () => number) {
  const [box, setBox] = createSignal({ w: 0, h: 0 });
  let observer: ResizeObserver | undefined;

  const ref = (el: HTMLElement) => {
    observer?.disconnect();
    observer = new ResizeObserver(([entry]) =>
      setBox({ w: entry.contentRect.width, h: entry.contentRect.height }),
    );
    observer.observe(el);
  };
  onCleanup(() => observer?.disconnect());

  const size = () => {
    const { w, h } = box();
    const n = Math.max(1, count());
    let best = 0;
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      const maxW = (w - GAP * (cols - 1)) / cols;
      const maxH = (h - GAP * (rows - 1)) / rows;
      best = Math.max(best, Math.min(maxW, (maxH * 16) / 9));
    }
    best = Math.max(0, Math.floor(best));
    return { width: best, height: Math.floor((best * 9) / 16) };
  };

  return { ref, size };
}

/**
 * Participants: fitted grid, or a stage with a strip of the others when something is focused
 */
function Participants() {
  const { t } = useLingui();
  const voice = useVoice();
  const allTracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );
  // you can hide your own share tile; everyone else still sees it
  const tracks = () =>
    voice.showOwnShare()
      ? allTracks()
      : allTracks().filter(
          (ref: TrackReferenceOrPlaceholder) => !(ref.source === Track.Source.ScreenShare && isLocal(ref.participant)),
        );

  const stageKey = () => {
    const all = tracks();
    const choice = focusChoice();
    if (choice === null) return undefined;
    if (choice && all.some((ref: TrackReferenceOrPlaceholder) => trackKey(ref) === choice)) return choice;
    const share = all.find(
      (ref: TrackReferenceOrPlaceholder) =>
        ref.source === Track.Source.ScreenShare && !isLocal(ref.participant),
    );
    return share ? trackKey(share) : undefined;
  };

  // useTracks hands out new ref objects on every room event (speaking, connection
  // quality, mute), so the stage keeps the same ref while it is the same track.
  // A new ref object would rebuild the stage and its <video>, which shows as the
  // picture blinking every few seconds.
  const staged = createMemo<TrackReferenceOrPlaceholder | undefined>(
    () => {
      const key = stageKey();
      return key
        ? tracks().find((ref: TrackReferenceOrPlaceholder) => trackKey(ref) === key)
        : undefined;
    },
    undefined,
    { equals: (a, b) => (!a && !b) || (!!a && !!b && sameTrack(a, b)) },
  );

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

  const grid = useFit(() => tracks().length);
  const main = useFit(() => 1);

  return (
    <Show
      when={staged()}
      keyed
      fallback={
        <Fitted data-voice-grid=""
          ref={grid.ref}
          style={{
            "--tile-w": `${grid.size().width}px`,
            "--tile-h": `${grid.size().height}px`,
          }}
        >
          <TrackLoop tracks={tracks}>
            {() => (
              <div class="slot">
                <ParticipantTile />
              </div>
            )}
          </TrackLoop>
        </Fitted>
      }
    >
      {(ref) => (
        <Focus>
          <div
            class="main"
            ref={main.ref}
            style={{
              "--tile-w": `${main.size().width}px`,
              "--tile-h": `${main.size().height}px`,
            }}
          >
            <div class="slot">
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
          </div>
          <Show when={others().length}>
            <div class="strip">
              <TrackLoop tracks={others}>
                {() => (
                  <div class="mini">
                    <ParticipantTile />
                  </div>
                )}
              </TrackLoop>
            </div>
          </Show>
        </Focus>
      )}
    </Show>
  );
}

const Fitted = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    display: "flex",
    flexWrap: "wrap",
    alignContent: "center",
    justifyContent: "center",
    gap: `${GAP}px`,

    "& .slot": {
      width: "var(--tile-w)",
      height: "var(--tile-h)",
    },

    "& .slot > *": {
      width: "100%",
      height: "100%",
    },
  },
});

const Focus = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    display: "flex",
    flexDirection: "column",
    gap: `${GAP}px`,

    "& .main": {
      position: "relative",
      flex: 1,
      minHeight: 0,
      display: "grid",
      placeItems: "center",
    },

    "& .main .slot": {
      position: "relative",
      width: "var(--tile-w)",
      height: "var(--tile-h)",
    },

    "& .main .slot > :first-child": {
      width: "100%",
      height: "100%",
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
      height: "108px",
      display: "flex",
      justifyContent: "center",
      gap: "var(--gap-sm)",
      overflowX: "auto",
    },

    "& .strip .mini": {
      height: "100%",
      width: "192px",
      flexShrink: 0,
    },

    "& .strip .mini > *": {
      width: "100%",
      height: "100%",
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
 * Normal channel chat panel for fullscreen mode
 */
function FullscreenChat(props: { channel: Channel; onClose: () => void }) {
  const client = useClient();
  const { t } = useLingui();
  let jumpToBottomRef: ((nearby?: string) => void) | undefined;

  return (
    <ChatContainer
      onClick={(e: MouseEvent) => e.stopPropagation()}
      onDblClick={(e: MouseEvent) => e.stopPropagation()}
      onKeyDown={(e: KeyboardEvent) => e.stopPropagation()}
    >
      <ChatHeader>
        <Symbol size={18}>chat</Symbol>
        <ChatTitle>{props.channel.name || t`Chat`}</ChatTitle>
        <button
          type="button"
          class="close-btn"
          aria-label={t`Close chat`}
          onClick={props.onClose}
        >
          <Symbol size={18}>close</Symbol>
        </button>
      </ChatHeader>
      <ChatMessages>
        <Messages
          channel={props.channel}
          lastReadId={() => undefined}
          highlightedMessageId={() => undefined}
          clearHighlightedMessage={() => {}}
          jumpToBottomRef={(fn) => (jumpToBottomRef = fn)}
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
        />
      </ChatMessages>
      <ChatComposer>
        <Suspense>
          <MessageComposition
            channel={props.channel}
            onMessageSend={() => jumpToBottomRef?.()}
          />
        </Suspense>
      </ChatComposer>
    </ChatContainer>
  );
}

const ChatContainer = styled("div", {
  base: {
    width: "360px",
    maxWidth: "42vw",
    height: "100%",
    flexShrink: 0,
    background: "var(--gangio-chat, #16181f)",
    borderLeft: "1px solid rgba(255, 255, 255, 0.08)",
    display: "flex",
    flexDirection: "column",
    zIndex: 30,
    color: "var(--md-sys-color-on-surface)",
  },
});

const ChatHeader = styled("div", {
  base: {
    flexShrink: 0,
    height: "48px",
    padding: "0 14px",
    borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    color: "var(--md-sys-color-on-surface)",
    "& .close-btn": {
      marginLeft: "auto",
      width: "28px",
      height: "28px",
      borderRadius: "8px",
      border: "none",
      display: "grid",
      placeItems: "center",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: {
        color: "var(--md-sys-color-on-surface)",
        background: "rgba(255, 255, 255, 0.08)",
      },
    },
  },
});

const ChatTitle = styled("div", {
  base: {
    fontWeight: 700,
    fontSize: "14px",
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const ChatMessages = styled("div", {
  base: {
    position: "relative",
    flex: 1,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  },
});

const ChatComposer = styled("div", {
  base: {
    flexShrink: 0,
    paddingTop: "4px",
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
                <div class="backdrop" style={{ "background-image": `url('${user().avatar}')` }} />
              </Show>
              <div class="ring">
                <Avatar
                  src={user().avatar}
                  fallback={user().username}
                  size={80}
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
                ...(isLocal(participant) && track?.source === Track.Source.Camera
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
            data-dock=""
            style={{
              position: "absolute",
              bottom: "16px",
              left: "16px",
              display: "flex",
              "pointer-events": showOverlay() ? "auto" : "none",
              "z-index": 40,
              opacity: showOverlay() ? 1 : 0,
              transition: "opacity 0.3s ease",
            }}
          >
            <PillButton
              type="button"
              data-on={isChatOpen() ? "" : undefined}
              onClick={() => setIsChatOpen(!isChatOpen())}
              aria-label={isChatOpen() ? t`Hide chat` : t`Show chat`}
              title={isChatOpen() ? t`Hide chat` : t`Show chat`}
            >
              <Symbol size={18}>{isChatOpen() ? "right_panel_close" : "chat"}</Symbol>
            </PillButton>
          </div>

          <div
            class="controls-container"
            data-dock=""
            style={{
              position: "absolute",
              bottom: "16px",
              left: "50%",
              transform: "translateX(-50%)",
              display: "flex",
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
        <FullscreenChat channel={voice.channel()!} onClose={() => setIsChatOpen(false)} />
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
      opacity: 0.45,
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
      boxShadow: "0 0 0 3px #10b981",
    },
  },
});

/**
 * Shown when the track source is a screenshare
 */
function ScreenshareTile() {
  const participant = useEnsureParticipant();
  const track = useMaybeTrackRefContext();
  const room = useMaybeRoomContext();
  const client = useClient();
  const user = useUser(participant.identity);
  const voice = useVoice();
  const { t } = useLingui();

  const isMuted = useIsMuted({
    participant,
    source: Track.Source.ScreenShareAudio,
  });

  const isOwnShare = () => isLocal(participant);
  const stopped = () => !isOwnShare() && !!stoppedStreams()[participant.identity];

  // Track remote watchers and reply to hellos so everyone sees an accurate count
  createEffect(() => {
    const lk = room?.();
    if (!lk) return;
    const onData = (payload: Uint8Array, p?: Participant, _kind?: unknown, topic?: string) => {
      if (topic !== WATCH_TOPIC || !p || p.isLocal) return;
      try {
        const msg = JSON.parse(watchDec.decode(payload)) as {
          streamer?: string;
          watching?: boolean;
          hello?: boolean;
        };
        if (msg.hello) {
          if (!isOwnShare()) {
            publishWatchPacket(lk, { streamer: participant.identity, watching: !stopped() });
          }
          return;
        }
        if (typeof msg.streamer === "string" && typeof msg.watching === "boolean") {
          setStreamWatcherState(msg.streamer, p.identity, msg.watching);
        }
      } catch {
        // ignore malformed packets
      }
    };
    const onLeave = (p: Participant) => {
      removeWatcherEverywhere(p.identity);
    };
    const onUnpub = (pub: { source?: Track.Source }, p: Participant) => {
      if (pub.source === Track.Source.ScreenShare) clearStreamState(p.identity);
    };
    lk.on(RoomEvent.DataReceived, onData);
    lk.on(RoomEvent.ParticipantDisconnected, onLeave);
    lk.on(RoomEvent.TrackUnpublished, onUnpub);
    publishWatchPacket(lk, { hello: true });
    if (!isOwnShare()) {
      publishWatchPacket(lk, { streamer: participant.identity, watching: !stopped() });
    }
    onCleanup(() => {
      lk.off(RoomEvent.DataReceived, onData);
      lk.off(RoomEvent.ParticipantDisconnected, onLeave);
      lk.off(RoomEvent.TrackUnpublished, onUnpub);
      if (!isOwnShare()) {
        publishWatchPacket(lk, { streamer: participant.identity, watching: false });
      }
    });
  });

  const toggleWatch = (e?: Event) => {
    e?.stopPropagation();
    if (isOwnShare()) return;
    const nextStopped = !stopped();
    setStoppedStreams((prev) => ({ ...prev, [participant.identity]: nextStopped }));
    const pub = track?.publication as RemoteTrackPublication | undefined;
    if (pub && typeof pub.setSubscribed === "function") {
      try {
        pub.setSubscribed(!nextStopped);
      } catch {
        // ignore
      }
    }
    const audioPub = participant.getTrackPublication(Track.Source.ScreenShareAudio) as
      | RemoteTrackPublication
      | undefined;
    if (audioPub && typeof audioPub.setSubscribed === "function") {
      try {
        audioPub.setSubscribed(!nextStopped);
      } catch {
        // ignore
      }
    }
    if (nextStopped && document.fullscreenElement === videoRef) {
      void document.exitFullscreen();
    }
    publishWatchPacket(room?.(), { streamer: participant.identity, watching: !nextStopped });
  };

  const watchers = () => {
    const lk = room?.();
    const remotes = (streamWatchers()[participant.identity] ?? []).filter(
      (id) => id !== participant.identity && (!lk || lk.remoteParticipants.has(id)),
    );
    const list = [...remotes];
    if (!isOwnShare() && !stopped()) {
      const me = lk?.localParticipant.identity ?? client().user?.id;
      if (me && !list.includes(me)) list.unshift(me);
    }
    return list;
  };

  const watchTooltip = () => {
    const list = watchers();
    if (!list.length) return "No one watching";
    const nameOf = (id: string) => {
      const u = client().users.get(id);
      return u?.displayName || u?.username || "Someone";
    };
    const names = list.map(nameOf);
    if (names.length === 1) return `${names[0]} watching.`;
    if (names.length === 2) return `${names[0]}, ${names[1]} watching.`;
    return `${names[0]}, ${names[1]} +${names.length - 2} watching.`;
  };

  // your own preview pauses when you ask, or while Gangio isn't focused (if you chose that)
  const [away, setAway] = createSignal(typeof document !== "undefined" && !document.hasFocus());
  const onBlur = () => setAway(true);
  const onFocus = () => setAway(false);
  window.addEventListener("blur", onBlur);
  window.addEventListener("focus", onFocus);
  onCleanup(() => {
    window.removeEventListener("blur", onBlur);
    window.removeEventListener("focus", onFocus);
  });
  const ownPaused = () => isOwnShare() && (voice.previewPaused() || (voice.autoPausePreview() && away()));

  // what the stream is sending: from the encoder for you, the video size for others
  const [seen, setSeen] = createSignal<{ h: number; fps?: number }>();
  const timer = setInterval(() => {
    const video = videoRef?.querySelector("video");
    if (!video || !video.videoHeight) return;
    const shortSide = Math.min(video.videoWidth, video.videoHeight);
    let fps: number | undefined;
    const q = (video as HTMLVideoElement & { getVideoPlaybackQuality?: () => VideoPlaybackQuality }).getVideoPlaybackQuality?.();
    if (q) {
      const now = performance.now();
      const last = (video as unknown as { _q?: [number, number] })._q;
      if (last) fps = Math.round(((q.totalVideoFrames - last[0]) * 1000) / (now - last[1]));
      (video as unknown as { _q?: [number, number] })._q = [q.totalVideoFrames, now];
    }
    setSeen({ h: shortSide, fps });
  }, 2000);
  onCleanup(() => clearInterval(timer));

  const QUALITY_HEIGHT: Record<string, number> = { low: 360, medium: 720, high: 1080, ultra: 1440, "4k": 2160 };
  const quality = () => {
    const h = isOwnShare() ? QUALITY_HEIGHT[voice.screenshareResolution()] : seen()?.h;
    if (!h) return undefined;
    const fps = isOwnShare() ? voice.screenshareFrameRate() : seen()?.fps;
    const tag = h >= 2000 ? "4K" : h >= 1400 ? "QHD" : h >= 1000 ? "FHD" : h >= 700 ? "HD" : "SD";
    const lines = h >= 2000 ? "2160p" : h >= 1400 ? "1440p" : h >= 1000 ? "1080p" : h >= 700 ? "720p" : `${h}p`;
    // a few frames under the target reads as noise: round to the usual rates
    const rate = fps ? [15, 24, 30, 60].reduce((a, b) => (Math.abs(b - fps) < Math.abs(a - fps) ? b : a)) : undefined;
    return { tag, text: rate ? `${lines} ${rate}` : lines };
  };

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

  createEffect(() => {
    if (!isOwnShare()) return;
    const video = videoRef?.querySelector("video");
    if (!video) return;
    if (ownPaused()) video.pause();
    else video.play().catch(() => {});
  });

  const toggleFullscreen = (e: Event) => {
    if ((e.target as HTMLElement).closest('.controls-container') || (e.target as HTMLElement).closest('.top-controls')) return;
    e.stopPropagation();
    // nothing to look at while your own preview is paused
    if (ownPaused()) return;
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
      use:floating={{
        contextMenu: () => (
          <StreamContextMenu
            user={user().user!}
            tile={() => videoRef}
            local={isOwnShare()}
            stopped={stopped()}
            onToggleWatch={toggleWatch}
            onFocus={track ? () => toggleFocus(trackKey(track)) : undefined}
          />
        ),
      }}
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
            zIndex: 15,
            display: "flex",
            alignItems: "center",
            gap: "6px",
            transition: "opacity 0.3s ease",
          })}
          style={{
            opacity: isFullscreen() ? (showOverlay() ? 1 : 0) : 1,
            "pointer-events": isFullscreen() && !showOverlay() ? "none" : "auto",
          }}
        >
          <div
            class={css({
              background: "var(--md-sys-color-error)",
              color: "var(--md-sys-color-on-error)",
              padding: "2px 6px",
              borderRadius: "4px",
              fontSize: "10px",
              fontWeight: "bold",
              display: "flex",
              alignItems: "center",
              gap: "4px",
              textTransform: "uppercase",
              boxShadow: "0 2px 4px rgba(0,0,0,0.3)",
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
          <Show when={quality()}>
            {(q) => (
              <div
                class={css({
                  display: "flex",
                  alignItems: "center",
                  gap: "5px",
                  padding: "2px 7px",
                  borderRadius: "4px",
                  fontSize: "10px",
                  fontWeight: 700,
                  color: "#fff",
                  background: "rgba(0, 0, 0, 0.6)",
                  fontVariantNumeric: "tabular-nums",
                })}
              >
                <b style={{ color: "#a996ff" }}>{q().tag}</b>
                {q().text}
              </div>
            )}
          </Show>
          <Tooltip content={() => watchTooltip()} placement="bottom" aria={watchTooltip()}>
            <div
              onClick={(e) => e.stopPropagation()}
              onDblClick={(e) => e.stopPropagation()}
              class={css({
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                padding: "2px 7px",
                borderRadius: "4px",
                fontSize: "10px",
                fontWeight: 700,
                color: "#fff",
                background: "rgba(0, 0, 0, 0.6)",
                fontVariantNumeric: "tabular-nums",
                cursor: "default",
              })}
            >
              <Symbol size={13}>visibility</Symbol>
              <span>{watchers().length}</span>
            </div>
          </Tooltip>
        </div>

        <Show when={!isOwnShare()}>
          <Show
            when={!stopped()}
            fallback={
              <PausedOverlay onClick={(e) => e.stopPropagation()}>
                <PausedIcon>
                  <Symbol size={44}>visibility_off</Symbol>
                </PausedIcon>
                <PausedText>Stream paused</PausedText>
                <WatchAgainBtn type="button" onClick={toggleWatch}>
                  <Symbol size={16}>visibility</Symbol>
                  <span>{t`Watch stream`}</span>
                </WatchAgainBtn>
              </PausedOverlay>
            }
          >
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
        </Show>

        <Show when={isOwnShare()}>
          {/* your own share: live, unless you paused the preview */}
          <VideoTrack
            style={{
              "grid-area": "1/1",
              "object-fit": "contain",
              width: "100%",
              height: "100%",
              "will-change": "auto",
              opacity: ownPaused() ? 0 : 1,
            }}
            trackRef={track as TrackReference}
            manageSubscription={false}
          />
          <Show when={ownPaused()}>
            <PausedOverlay>
              <PausedIcon>
                <Symbol size={48}>screen_share</Symbol>
              </PausedIcon>
              <PausedText>{t`You are sharing your screen`}</PausedText>
              <PausedSubtext>
                {voice.previewPaused() ? t`Preview paused to save resources` : t`Preview paused while Gangio isn't focused`}
              </PausedSubtext>
            </PausedOverlay>
          </Show>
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
            <Show when={!isOwnShare() && !stopped()}>
              <Tooltip content={() => "Stop watching"} placement="top" aria="Stop watching">
                <FullscreenButtonIcon onClick={toggleWatch}>
                  <Symbol size={20}>visibility_off</Symbol>
                </FullscreenButtonIcon>
              </Tooltip>
              <FullscreenButtonIcon onClick={toggleFullscreen}>
                <Symbol size={22}>{isFullscreen() ? "fullscreen_exit" : "fullscreen"}</Symbol>
              </FullscreenButtonIcon>
            </Show>
          </OverlayInner>
        </Overlay>

        <Show when={isFullscreen()}>
          <div
            class="top-controls"
            data-dock=""
            style={{
              position: "absolute",
              bottom: "16px",
              left: "16px",
              display: "flex",
              "pointer-events": showOverlay() ? "auto" : "none",
              "z-index": 40,
              opacity: showOverlay() ? 1 : 0,
              transition: "opacity 0.3s ease",
            }}
          >
            <PillButton
              type="button"
              data-on={isChatOpen() ? "" : undefined}
              onClick={() => setIsChatOpen(!isChatOpen())}
              aria-label={isChatOpen() ? t`Hide chat` : t`Show chat`}
              title={isChatOpen() ? t`Hide chat` : t`Show chat`}
            >
              <Symbol size={18}>{isChatOpen() ? "right_panel_close" : "chat"}</Symbol>
            </PillButton>
          </div>

          <div
            class="controls-container"
            data-dock=""
            style={{
              position: "absolute",
              bottom: "16px",
              left: "50%",
              transform: "translateX(-50%)",
              display: "flex",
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
        <FullscreenChat channel={voice.channel()!} onClose={() => setIsChatOpen(false)} />
      </Show>
    </div>
  );
}

const tile = cva({
  base: {
    display: "grid",
    borderRadius: "14px",
    position: "relative",

    color: "#fff",
    background: "var(--md-sys-color-surface-container-high)",

    overflow: "hidden",
    outlineWidth: "2px",
    outlineStyle: "solid",
    outlineOffset: "-2px",
    outlineColor: "transparent",
    transition: "outline-color 0.2s ease",
    "&:hover": {
      outlineColor: "color-mix(in srgb, var(--md-sys-color-on-surface) 18%, transparent)",
    },
  },
  variants: {
    speaking: {
      // a live green edge while someone talks
      true: {
        outlineColor: "#10b981 !important",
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

    padding: "8px",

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
        opacity: 1,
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
    maxWidth: "100%",
    width: "100%",
    gap: "6px",
    padding: "0",
    fontSize: "13px",
    // the name sits in a small dark chip in the corner
    "& > :first-child": {
      flexGrow: 0,
      maxWidth: "calc(100% - 40px)",
      padding: "3px 8px",
      borderRadius: "8px",
      background: "rgba(0, 0, 0, 0.6)",
      backdropFilter: "blur(6px)",
    },

    display: "flex",
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    pointerEvents: "auto",
    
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

const WatchAgainBtn = styled("button", {
  base: {
    marginTop: "10px",
    height: "36px",
    padding: "0 16px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "13px",
    fontWeight: 700,
    color: "#fff",
    background: "#7c5cff",
    boxShadow: "0 6px 16px rgba(124, 92, 255, 0.35)",
    transition: "filter 0.15s, transform 0.15s",
    _hover: { filter: "brightness(1.1)", transform: "translateY(-1px)" },
  }
});
