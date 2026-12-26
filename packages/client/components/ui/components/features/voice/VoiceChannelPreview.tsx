import { For, Match, Show, Switch, createSignal, onCleanup, splitProps } from "solid-js";
import { Portal } from "solid-js/web";

import { useLingui } from "@lingui-solid/solid/macro";
import {
  TrackLoop,
  useEnsureParticipant,
  useIsMuted,
  useIsSpeaking,
  useTracks,
} from "solid-livekit-components";

import { Track } from "livekit-client";
import { Channel, VoiceParticipant } from "stoat.js";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { UserContextMenu } from "@revolt/app";
import { useClient } from "@revolt/client";
import { activityFor, fetchStreamThumb, frameFor, watchActivity } from "@revolt/common/lib/gangio";
import {
  canMoveMembers,
  draggedUser,
  endUserDrag,
  startUserDrag,
} from "@revolt/common/lib/voiceMove";
import { useUser } from "@revolt/markdown/users";
import { InRoom, useVoice } from "@revolt/rtc";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Avatar, Ripple, typography } from "../../design";
import { NameGlow } from "../legacy/Username";
import { Row } from "../../layout";

import { VoiceStatefulUserIcons } from "./VoiceStatefulUserIcons";

/**
 * Render a preview of users (or the active participants) for a given channel
 *
 * Designed for the server sidebar to be below channels
 */
export function VoiceChannelPreview(props: { channel: Channel }) {
  return (
    <InRoom
      channelId={props.channel.id}
      fallback={<VariantPreview channel={props.channel} />}
    >
      <VariantLive channel={props.channel} />
    </InRoom>
  );
}

/**
 * Use API as the source of truth
 */
function VariantLive(props: { channel: Channel }) {
  const tracks = useTracks(
    [{ source: Track.Source.Camera, withPlaceholder: true }],
    { onlySubscribed: false },
  );

  return (
    <Base>
      <TrackLoop tracks={tracks}>{() => <ParticipantLive channel={props.channel} />}</TrackLoop>
    </Base>
  );
}

/**
 * Use LiveKit as the source of truth
 */
function VariantPreview(props: { channel: Channel }) {
  return (
    <Show when={props.channel.voiceParticipants.size}>
      <Base>
        <For each={[...props.channel.voiceParticipants.values()]}>
          {(participant) => (
            <ParticipantPreview participant={participant} channel={props.channel} />
          )}
        </For>
      </Base>
    </Show>
  );
}

/**
 * Live variant of participant
 */
function ParticipantLive(props: { channel: Channel }) {
  const participant = useEnsureParticipant();

  // these were hard-coded off, so your own share never showed in your own call
  const cameraOff = useIsMuted({ participant, source: Track.Source.Camera });
  const screenOff = useIsMuted({ participant, source: Track.Source.ScreenShare });

  const isMuted = useIsMuted({
    participant,
    source: Track.Source.Microphone,
  });

  const isSpeaking = useIsSpeaking(participant);

  return (
    <CommonUser
      userId={participant.identity}
      speaking={isSpeaking()}
      muted={isMuted()}
      deafened={
        props.channel.voiceParticipants.get(participant.identity)?.isReceiving() === false
      }
      camera={!cameraOff()}
      screenshare={!screenOff()}
      channel={props.channel}
      isLive
    />
  );
}

/**
 * Preview variant of participant
 */
function ParticipantPreview(props: { participant: VoiceParticipant; channel: Channel }) {
  return (
    <CommonUser
      userId={props.participant.userId}
      speaking={false}
      muted={!props.participant.isPublishing()}
      deafened={!props.participant.isReceiving()}
      camera={props.participant.isCamera()}
      screenshare={props.participant.isScreensharing()}
      channel={props.channel}
    />
  );
}

/**
 * Component used for both variants
 */
function CommonUser(props: {
  userId: string;
  speaking: boolean;
  muted: boolean;
  deafened: boolean;
  camera: boolean;
  screenshare: boolean;
  channel?: Channel;
  isLive?: boolean;
}) {
  const [iconProps, rest] = splitProps(props, [
    "muted",
    "deafened",
    "camera",
    "screenshare",
  ]);

  const user = useUser(() => rest.userId);
  const client = useClient();
  const { t } = useLingui();

  // what they're sharing, e.g. "Watching YouTube"
  // eslint-disable-next-line solid/reactivity
  onCleanup(watchActivity(rest.userId));
  const rawActivity = () => activityFor(rest.userId, client().user?.id);
  const activity = () => {
    const a = rawActivity();
    if (!a) return undefined;
    const app = a.text;
    switch (a.kind) {
      case "watching":
        return t`Watching ${app}`;
      case "listening":
        return t`Listening to ${app}`;
      case "playing":
        return t`Playing ${app}`;
      default:
        return t`Streaming ${app}`;
    }
  };

  // hover a streamer: live preview card with "Join stream"
  const [card, setCard] = createSignal<{ left: number; top: number }>();
  let row!: HTMLDivElement;
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;
  const openCard = () => {
    clearTimeout(hoverTimer);
    if (!iconProps.screenshare || !rest.channel) return;
    hoverTimer = setTimeout(() => {
      const r = row.getBoundingClientRect();
      setCard({ left: r.right + 10, top: Math.max(8, Math.min(r.top - 40, window.innerHeight - 290)) });
    }, 220);
  };
  const closeCard = () => {
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => setCard(), 160);
  };
  onCleanup(() => clearTimeout(hoverTimer));

  // people with Move Members can drag others between voice channels
  const canDrag = () => !!rest.channel?.server && canMoveMembers(rest.channel.server);

  return (
    <div
      ref={(el: HTMLDivElement) => {
        row = el;
        // the channel list reorders channels on mousedown (native listener on the
        // channel item): keep presses on a person to ourselves so dragging them
        // moves the person, not the whole channel
        const keep = (event: Event) => {
          if (canDrag()) event.stopPropagation();
        };
        el.addEventListener("mousedown", keep);
        el.addEventListener("touchstart", keep, { passive: true });
      }}
      draggable={canDrag()}
      onDragStart={(event) => {
        event.stopPropagation();
        if (!canDrag()) return;
        setCard();
        startUserDrag(event, {
          id: rest.userId,
          serverId: rest.channel!.serverId,
          sourceChannelId: rest.channel!.id,
          name: user().username,
          avatar: user().avatar,
        });
      }}
      onDragEnd={endUserDrag}
      style={{
        cursor: canDrag() ? "grab" : undefined,
        opacity: draggedUser()?.id === rest.userId ? 0.4 : 1,
        transition: "opacity 0.15s ease",
      }}
      onMouseEnter={openCard}
      onMouseLeave={closeCard}
      class={previewUser({ speaking: rest.speaking })}
      use:floating={{
        userCard: {
          user: user().user!,
          member: user().member,
        },
        contextMenu: () => (
          <UserContextMenu
            user={user().user!}
            member={user().member}
            inVoice={rest.isLive}
          />
        ),
      }}
    >
      <Ripple />
      <span class="av">
        <Avatar
          size={24}
          src={user().avatar}
          fallback={user().username}
          frame={frameFor(rest.userId)}
        />
      </span>{" "}
      <PreviewName>
        <PreviewUsername>
          <NameGlow userId={rest.userId}>{user().username}</NameGlow>
        </PreviewUsername>
        <Show when={activity()}>
          <PreviewActivity title={activity()}>
            <Switch fallback={<i class="live" />}>
              <Match when={rawActivity()?.text === "3D Room"}>
                <span class="act-ico room">
                  <Symbol size={12}>view_in_ar</Symbol>
                </span>
              </Match>
              <Match when={rawActivity()?.kind === "playing"}>
                <span class="act-ico game">
                  <Symbol size={12}>sports_esports</Symbol>
                </span>
              </Match>
              <Match when={rawActivity()?.kind === "listening"}>
                <span class="act-ico music">
                  <Symbol size={12}>music_note</Symbol>
                </span>
              </Match>
              <Match when={rawActivity()?.kind === "watching"}>
                <span class="act-ico watch">
                  <Symbol size={12}>play_circle</Symbol>
                </span>
              </Match>
            </Switch>
            {activity()}
          </PreviewActivity>
        </Show>
      </PreviewName>
      <Row gap="sm">
        <VoiceStatefulUserIcons {...iconProps} userId={rest.userId} />
      </Row>
      <Show when={card() && rest.channel}>
        <Portal>
          <LivePreview
            style={{ left: `${card()!.left}px`, top: `${card()!.top}px` }}
            userId={rest.userId}
            name={user().username}
            activity={activity()}
            channel={rest.channel!}
            onEnter={() => clearTimeout(hoverTimer)}
            onLeave={closeCard}
            onDone={() => setCard()}
          />
        </Portal>
      </Show>
    </div>
  );
}

/**
 * Floating stream card: preview frame, what they're sharing, join button
 */
function LivePreview(props: {
  style: Record<string, string>;
  userId: string;
  name: string;
  activity?: string;
  channel: Channel;
  onEnter: () => void;
  onLeave: () => void;
  onDone: () => void;
}) {
  const { t } = useLingui();
  const state = useState();
  const voice = useVoice();
  const navigate = useNavigate();
  const [image, setImage] = createSignal<string | null>();

  const load = () =>
    fetchStreamThumb(state.auth.getSession()?.token, props.userId)
      .then((r) => setImage(r.image))
      .catch(() => setImage(null));
  load();
  const timer = setInterval(load, 15_000);
  onCleanup(() => clearInterval(timer));

  const inCall = () => voice.channel()?.id === props.channel.id;

  function join() {
    if (!inCall()) voice.connect(props.channel);
    navigate(props.channel.path);
    props.onDone();
  }

  return (
    <LiveCard
      style={props.style}
      onMouseEnter={props.onEnter}
      onMouseLeave={props.onLeave}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div class="frame">
        <Show
          when={image()}
          fallback={
            <div class="empty">
              <Symbol size={28}>{image() === undefined ? "hourglass_empty" : "screen_share"}</Symbol>
              <span>{image() === undefined ? t`Loading preview…` : t`Preview coming up`}</span>
            </div>
          }
        >
          <img src={image()!} alt="" />
        </Show>
        <span class="live">{t`LIVE`}</span>
      </div>
      <div class="info">
        <div class="who">
          <b>{props.name}</b>
          <span>{props.activity ?? t`Streaming`}</span>
        </div>
        <button type="button" onClick={join}>
          <Symbol size={18}>{inCall() ? "visibility" : "login"}</Symbol>
          {inCall() ? t`Watch stream` : t`Join stream`}
        </button>
      </div>
    </LiveCard>
  );
}

const LiveCard = styled("div", {
  base: {
    position: "fixed",
    zIndex: 10000,
    width: "300px",
    overflow: "hidden",
    borderRadius: "16px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 22px 50px -16px rgba(0, 0, 0, 0.6), inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
    animation: "gangioFlyIn 0.18s cubic-bezier(.22,1,.36,1) both",
    "& .frame": {
      position: "relative",
      aspectRatio: "16 / 9",
      background: "#0b0b10",
      overflow: "hidden",
    },
    "& .frame img": { width: "100%", height: "100%", objectFit: "cover", display: "block" },
    "& .empty": {
      position: "absolute",
      inset: 0,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: "6px",
      fontSize: "12px",
      fontWeight: 600,
      color: "rgba(255, 255, 255, 0.6)",
      background: "radial-gradient(80% 80% at 50% 30%, rgba(124, 92, 255, 0.35), transparent 70%), #0b0b10",
    },
    "& .live": {
      position: "absolute",
      top: "10px",
      left: "10px",
      padding: "2px 8px",
      borderRadius: "6px",
      fontSize: "11px",
      fontWeight: 900,
      letterSpacing: "0.06em",
      color: "#fff",
      background: "#ef4444",
      boxShadow: "0 4px 12px rgba(239, 68, 68, 0.45)",
    },
    "& .info": { display: "flex", alignItems: "center", gap: "10px", padding: "12px" },
    "& .who": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column" },
    "& .who b": { fontSize: "14px", fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .who span": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& button": {
      flexShrink: 0,
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "36px",
      padding: "0 14px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 800,
      color: "#fff",
      background: "#10b981",
      _hover: { filter: "brightness(1.08)" },
    },
  },
});

const Base = styled("div", {
  base: {
    minWidth: 0,
    display: "flex",
    flexDirection: "column",

    marginBlock: "var(--gap-sm)",
    marginInlineStart: "var(--gap-xl)",
    marginInlineEnd: "var(--gap-md)",

    color: "var(--md-sys-color-outline)",

    borderRadius: "var(--borderRadius-md)",
  },
});

const previewUser = cva({
  base: {
    padding: "var(--gap-sm)",
    position: "relative", // ... <Ripple />
    display: "flex",
    gap: "var(--gap-md)",
    alignItems: "center",
    borderRadius: "7px",
    _hover: { background: "var(--gangio-row-hover)" },

    "& .av": {
      display: "inline-flex",
      flexShrink: 0,
      borderRadius: "50%",
      transition: "box-shadow 0.2s ease",
    },
  },
  variants: {
    speaking: {
      true: {
        color: "var(--md-sys-color-on-surface)",

        "& .av": {
          boxShadow: "0 0 0 2px var(--brand-presence-online)",
        },
      },
    },
  },
});

const PreviewName = styled("div", {
  base: {
    flexGrow: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
  },
});

const PreviewActivity = styled("span", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "5px",
    marginTop: "-2px",
    fontSize: "11px",
    fontWeight: 600,
    lineHeight: "14px",
    color: "var(--md-sys-color-on-surface-variant)",
    overflow: "hidden",
    whiteSpace: "nowrap",
    textOverflow: "ellipsis",
    "& .live": {
      flexShrink: 0,
      width: "6px",
      height: "6px",
      borderRadius: "50%",
      background: "#ef4444",
      boxShadow: "0 0 0 2px rgba(239, 68, 68, 0.25)",
    },
    "& .act-ico": {
      flexShrink: 0,
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .act-ico.room": { color: "#a996ff" },
    "& .act-ico.game": { color: "#34d399" },
    "& .act-ico.music": { color: "#38bdf8" },
    "& .act-ico.watch": { color: "#fbbf24" },
  },
});

const PreviewUsername = styled("span", {
  base: {
    ...typography.raw(),

    paddingBlock: "2px",
    flexGrow: 1,
    overflow: "hidden",
    whiteSpace: "nowrap",
    textOverflow: "ellipsis",
  },
});
