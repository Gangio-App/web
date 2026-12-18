import { createEffect, createMemo, Match, Show, Switch, createSignal, onCleanup, For, lazy, Suspense } from "solid-js";

/** The 3D voice room (three.js), loaded only when someone opens it */
const VoiceRoom = lazy(() => import("@revolt/rtc/room/VoiceRoom"));
/** Chess in the call (chess.js), loaded when someone opens the board */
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
import { chessLive } from "@revolt/rtc/chess/live";
import { useState } from "@revolt/state";
import { Markdown } from "@revolt/markdown";
import { useUser } from "@revolt/markdown/users";
import { InRoom, useVoice } from "@revolt/rtc";
import { muteRoomAsk, roomAsk, roomAskMuted, roomView, setRoomAsk, setRoomView } from "@revolt/rtc/room/view";
import { activityFor, setMyActivity } from "@revolt/common/lib/gangio";
import { Avatar, IconButton } from "@revolt/ui/components/design";
import { OverflowingText } from "@revolt/ui/components/utils";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { NameGlow } from "../../legacy/Username";
import { VoiceStatefulUserIcons } from "../VoiceStatefulUserIcons";
import { WatchTogether } from "../WatchTogether";

import { VoiceCallCardActions } from "./VoiceCallCardActions";
import { VoiceCallCardStatus } from "./VoiceCallCardStatus";
import type { StageChat } from "./VoiceCallCard";

import { Channel, Message as MessageInterface } from "stoat.js";

/**
 * Call stage (active): top bar, fitted tiles or a focused stage, controls
 */
export function VoiceCallCardActiveRoom(props: { channel?: Channel; chat?: StageChat }) {
  const voice = useVoice();
  const { t } = useLingui();
  const channel = () => props.channel ?? voice.channel();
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
      // offer the 3D room when joining a server voice channel
      setRoomAsk(!!id && !!voice.channel()?.server && !roomAskMuted());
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
    <Room data-call-room="" data-idle={idle() ? "" : undefined}
      onPointerMove={wake} onPointerDown={wake} onKeyDown={wake} onFocusIn={wake}>
      <TopBar data-hud="">
        <Show when={channel()?.server}>
          <Segmented role="tablist" aria-label={t`Call view`}>
            <span class="thumb" data-at={roomView() ? "1" : "0"} />
            <button
              type="button"
              role="tab"
              aria-selected={!roomView()}
              title={t`Everyone's video`}
              onClick={() => setRoomView(false)}
            >
              <Symbol size={18}>grid_view</Symbol>
              <span>{t`Grid`}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={roomView()}
              title={t`Walk around the 3D room`}
              onClick={() => {
                setRoomAsk(false);
                setRoomView(true);
              }}
            >
              <Symbol size={18}>view_in_ar</Symbol>
              <span>{t`3D Room`}</span>
            </button>
          </Segmented>
        </Show>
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
      </TopBar>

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

      <Area>
        <Show when={roomAsk() && !roomView() && channel()?.server}>
          <AskRoom role="dialog" aria-label={t`Join the 3D room?`}>
            <div class="icon">
              <Symbol size={26}>view_in_ar</Symbol>
            </div>
            <div class="text">
              <strong>{t`Join the 3D room?`}</strong>
              <span>{t`Walk around, sit together and watch streams on the big screen.`}</span>
            </div>
            <div class="actions">
              <button
                type="button"
                class="primary"
                onClick={() => {
                  setRoomAsk(false);
                  setRoomView(true);
                }}
              >
                {t`Join 3D Room`}
              </button>
              <button type="button" onClick={() => setRoomAsk(false)}>
                {t`Stay on grid`}
              </button>
              <button
                type="button"
                class="link"
                onClick={() => {
                  muteRoomAsk();
                  setRoomAsk(false);
                }}
              >
                {t`Don't ask again`}
              </button>
            </div>
          </AskRoom>
        </Show>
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
              <Participants />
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

      <Controls data-hud="" data-dock="">
        <VoiceCallCardStatus channel={props.channel} />
        <VoiceCallCardActions
          size="sm"
          extra={
            <Show when={channel()}>
              <GamesButton
                chess={chessOpen()}
                watch={watchOpen()}
                attention={!chessOpen() && (challenges().length > 0 || myTurn())}
                onChess={() => setChessOpen(!chessOpen())}
                onWatch={() => setWatchOpen(!watchOpen())}
              />
            </Show>
          }
        />
      </Controls>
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

const TopBar = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: "8px",
    minHeight: "36px",
  },
});

/** Grid / Room switch: one pill, a sliding thumb under the active side */
const Segmented = styled("div", {
  base: {
    position: "relative",
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    padding: "3px",
    borderRadius: "999px",
    background: "var(--md-sys-color-surface-container-high)",

    "& .thumb": {
      position: "absolute",
      top: "3px",
      bottom: "3px",
      left: "3px",
      width: "calc(50% - 3px)",
      borderRadius: "999px",
      background: "var(--md-sys-color-primary)",
      transition: "transform 0.25s cubic-bezier(.2,.8,.2,1)",
    },
    "& .thumb[data-at='1']": { transform: "translateX(100%)" },

    "& button": {
      position: "relative",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "6px",
      height: "30px",
      padding: "0 14px",
      border: "none",
      borderRadius: "999px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "color 0.2s",
      _hover: { color: "var(--md-sys-color-on-surface)" },
    },
    "& button[aria-selected=true]": { color: "var(--md-sys-color-on-primary)" },
    "@media (max-width: 560px)": { "& button span": { display: "none" }, "& button": { padding: "0 12px" } },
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

/**
 * Games and activities for everyone in the call, in one button next to the
 * call controls
 */
function GamesButton(props: {
  chess: boolean;
  watch: boolean;
  attention: boolean;
  onChess: () => void;
  onWatch: () => void;
}) {
  const { t } = useLingui();
  const [open, setOpen] = createSignal(false);
  let wrap!: HTMLDivElement;
  const away = (e: PointerEvent) => {
    if (open() && !wrap.contains(e.target as Node)) setOpen(false);
  };
  document.addEventListener("pointerdown", away);
  onCleanup(() => document.removeEventListener("pointerdown", away));

  const Item = (p: { icon: string; title: string; text: string; on: boolean; onClick: () => void }) => (
    <button
      type="button"
      class="item"
      data-on={p.on ? "" : undefined}
      onClick={() => {
        setOpen(false);
        p.onClick();
      }}
    >
      <span class="icon">
        <Symbol size={22}>{p.icon}</Symbol>
      </span>
      <span class="text">
        <strong>{p.title}</strong>
        <span>{p.text}</span>
      </span>
      <Show when={p.on}>
        <span class="live">{t`Open`}</span>
      </Show>
    </button>
  );

  return (
    <GamesWrap ref={wrap}>
      <IconButton
        size="sm"
        variant={props.chess || props.watch || open() ? "filled" : "tonal"}
        onPress={() => setOpen(!open())}
        use:floating={{ tooltip: { placement: "top", content: t`Games and activities` } }}
      >
        <Symbol>stadia_controller</Symbol>
      </IconButton>
      <Show when={props.attention}>
        <span class="dot" />
      </Show>
      <Show when={open()}>
        <div class="menu">
          <span class="label">{t`Play together`}</span>
          <Item icon="chess" title={t`Chess`} text={t`Challenge someone, climb the leaderboard, run tournaments`} on={props.chess} onClick={props.onChess} />
          <Item icon="smart_display" title={t`Watch together`} text={t`Watch a YouTube video in sync with everyone`} on={props.watch} onClick={props.onWatch} />
        </div>
      </Show>
    </GamesWrap>
  );
}

const GamesWrap = styled("div", {
  base: {
    position: "relative",
    "& > .dot": {
      position: "absolute",
      top: "4px",
      right: "4px",
      width: "9px",
      height: "9px",
      borderRadius: "50%",
      background: "#e5484d",
      boxShadow: "0 0 0 2px var(--md-sys-color-surface-container)",
      pointerEvents: "none",
    },
    "& .menu": {
      position: "absolute",
      bottom: "calc(100% + 14px)",
      left: "50%",
      transform: "translateX(-50%)",
      zIndex: 20,
      width: "320px",
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      padding: "8px",
      borderRadius: "16px",
      background: "var(--md-sys-color-surface-container)",
      border: "1px solid var(--gangio-divider)",
      boxShadow: "0 18px 40px -14px rgba(0, 0, 0, 0.65)",
      animation: "gangioPopIn 0.22s cubic-bezier(.34,1.56,.64,1)",
    },
    "& .label": {
      padding: "4px 8px 6px",
      fontSize: "11px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .item": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "8px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      width: "100% !important",
      height: "auto !important",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .item .icon": {
      flexShrink: 0,
      width: "40px",
      height: "40px",
      borderRadius: "12px",
      display: "grid",
      placeItems: "center",
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
    "& .item .text": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
    "& .item strong": { fontSize: "14px" },
    "& .item .text span": { fontSize: "12.5px", lineHeight: 1.3, color: "var(--md-sys-color-on-surface-variant)" },
    "& .item .live": {
      flexShrink: 0,
      padding: "2px 8px",
      borderRadius: "999px",
      fontSize: "11px",
      fontWeight: 800,
      color: "#10b981",
      background: "color-mix(in srgb, #10b981 14%, transparent)",
    },
  },
});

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
    observer = new ResizeObserver(() =>
      setBox({ w: el.clientWidth, h: el.clientHeight }),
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
  const user = useUser(participant.identity);
  const voice = useVoice();
  const { t } = useLingui();

  const isMuted = useIsMuted({
    participant,
    source: Track.Source.ScreenShareAudio,
  });

  const isOwnShare = () => isLocal(participant);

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
        <Show when={quality()}>
          {(q) => (
            <div
              class={css({
                position: "absolute",
                top: "var(--gap-md)",
                left: "calc(var(--gap-md) + 52px)",
                zIndex: 15,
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
                transition: "opacity 0.3s ease",
              })}
              style={{ opacity: isFullscreen() ? (showOverlay() ? 1 : 0) : 1 }}
            >
              <b style={{ color: "#a996ff" }}>{q().tag}</b>
              {q().text}
            </div>
          )}
        </Show>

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

/** "Join the 3D room?" card over the grid when a call starts */
const AskRoom = styled("div", {
  base: {
    position: "absolute",
    left: "50%",
    bottom: "16px",
    transform: "translateX(-50%)",
    zIndex: 5,
    display: "flex",
    alignItems: "center",
    gap: "14px",
    width: "max-content",
    maxWidth: "calc(100% - 32px)",
    padding: "12px 12px 12px 14px",
    borderRadius: "16px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.07), 0 16px 40px rgba(0,0,0,0.45)",
    animation: "gangioPopIn 0.2s ease-out",
    flexWrap: "wrap",
    "& .icon": {
      display: "grid",
      placeItems: "center",
      width: "44px",
      height: "44px",
      flexShrink: 0,
      borderRadius: "12px",
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 16%, transparent)",
    },
    "& .text": { display: "flex", flexDirection: "column", gap: "2px", minWidth: "180px", flex: 1 },
    "& strong": { fontSize: "15px", fontWeight: 700 },
    "& .text span": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .actions": { display: "flex", alignItems: "center", gap: "8px" },
    "& button": {
      height: "36px",
      padding: "0 14px",
      border: "none",
      borderRadius: "10px",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 700,
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      transition: "filter 0.15s",
      _hover: { filter: "brightness(1.12)" },
    },
    "& button.primary": {
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
    "& button.link": {
      padding: "0 6px",
      background: "transparent",
      color: "var(--md-sys-color-on-surface-variant)",
      fontWeight: 600,
      _hover: { color: "var(--md-sys-color-on-surface)", filter: "none" },
    },
  },
});
