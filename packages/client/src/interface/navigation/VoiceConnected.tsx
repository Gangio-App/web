import { overlayEnabled } from "../../../components/common/lib/voiceOverlay";
import { Match, Show, Switch, createEffect, createSignal, on, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { VoiceTime } from "../VoiceTime";
import { useVoice } from "@revolt/rtc";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { roomView } from "@revolt/rtc/room/view";
import { useClient } from "@revolt/client";
import { useGenesisTier } from "@revolt/app/interface/GenesisIcon";
import { playingNow } from "./GameNow";

/**
 * Shown above your user panel while you are in a voice channel or call:
 * connection state, where you are, and the call controls you reach for most.
 */
export function VoiceConnected() {
  const { t } = useLingui();
  const voice = useVoice();
  const navigate = useNavigate();
  const { openModal } = useModals();

  const where = () => {
    const channel = voice.channel();
    if (!channel) return "";
    const name = channel.name ?? channel.recipient?.displayName ?? t`Call`;
    return channel.server ? `${name} / ${channel.server.name}` : name;
  };

  const goToChannel = () => {
    const channel = voice.channel();
    if (!channel) return;
    navigate(channel.serverId ? `/server/${channel.serverId}/channel/${channel.id}` : `/channel/${channel.id}`);
  };

  const connecting = () => voice.state() !== "CONNECTED";

  // Genesis unlocks the higher call qualities (the voice menus read this)
  const client = useClient();
  createEffect(() => {
    const bridge = window.gangioVoiceOverlay;
    const room = voice.room();
    // only while a game is running (Steam now-playing), never over the desktop or other apps
    if (!bridge || !room || !overlayEnabled() || connecting() || !playingNow()) return;
    // reading everyone's receive state here re-runs this effect when somebody deafens or undeafens
    const channel = voice.channel();
    const receiving = new Map<string, boolean>();
    channel?.voiceParticipants.forEach((v, id) => receiving.set(id, v.isReceiving()));
    const update = () => {
      const participants = [room.localParticipant, ...room.remoteParticipants.values()];
      const where = voice.channel() ? (() => {
        const ch = voice.channel()!;
        return { channel: ch.name ?? ch.recipient?.displayName ?? "Call", server: ch.server?.name };
      })() : undefined;
      bridge.update(participants.sort((a,b) => Number(b.isSpeaking)-Number(a.isSpeaking)).slice(0,8).map(p => {
        const profile = client().users.get(p.identity);
        return {
          name: profile?.displayName || profile?.username || p.name || p.identity,
          avatar: profile?.avatarURL ?? profile?.defaultAvatarURL,
          muted: !p.isMicrophoneEnabled,
          deafened: p.isLocal ? voice.deafen() : receiving.get(p.identity) === false,
          sharing: p.isScreenShareEnabled,
          video: p.isCameraEnabled,
          speaking: p.isSpeaking,
          ...where,
        };
      }));
    };
    update();
    const events = ["activeSpeakersChanged","participantConnected","participantDisconnected","trackMuted","trackUnmuted","trackPublished","trackUnpublished","localTrackPublished","localTrackUnpublished"] as const;
    for (const event of events) room.on(event,update);
    onCleanup(() => {
      for (const event of events) room.off(event,update);
      bridge.update([]);
    });
  });
  const tierOf = useGenesisTier();
  createEffect(() => voice.setGenesis(tierOf(client()?.user?.id) > 0));

  // connection quality and ping, like the bars Discord shows
  const [ping, setPing] = createSignal<number>();
  const [quality, setQuality] = createSignal<string>("unknown");
  createEffect(
    on(
      () => voice.room(),
      (room) => {
        setPing(undefined);
        if (!room) return;
        const tick = async () => {
          try {
            setQuality(String(room.localParticipant.connectionQuality));
            const pcs = room.engine.pcManager;
            let rtt: number | undefined;
            for (const pc of [pcs?.subscriber, pcs?.publisher]) {
              if (rtt !== undefined || !pc) continue;
              (await pc.getStats()).forEach((r: any) => {
                if (r.type === "candidate-pair" && r.nominated && r.state === "succeeded" && r.currentRoundTripTime != null)
                  rtt = r.currentRoundTripTime;
              });
            }
            setPing(rtt === undefined ? undefined : Math.round(rtt * 1000));
          } catch {
            // stats are best-effort
          }
        };
        tick();
        const timer = setInterval(tick, 3000);
        onCleanup(() => clearInterval(timer));
      },
    ),
  );
  // excellent / good / poor / lost from LiveKit, ping as a fallback before it reports
  const bars = () => {
    const q = quality();
    if (q === "excellent") return 3;
    if (q === "good") return 2;
    if (q === "poor") return 1;
    if (q === "lost") return 0;
    const p = ping();
    return p === undefined ? 3 : p < 120 ? 3 : p < 250 ? 2 : 1;
  };
  const qualityLabel = () => {
    switch (bars()) {
      case 3:
        return t`Excellent`;
      case 2:
        return t`Good`;
      case 1:
        return t`Poor`;
      default:
        return t`Connection lost`;
    }
  };
  const pingTip = () => {
    const p = ping();
    const label = qualityLabel();
    return p === undefined ? t`Connection: ${label}` : t`Ping ${p} ms · Connection: ${label}`;
  };

  return (
    <Show when={voice.channel()}>
      <Card data-connecting={connecting() ? "" : undefined}>
        <div class="top">
          <button
            class="state"
            data-bars={connecting() ? undefined : bars()}
            onClick={goToChannel}
          >
            <Show when={!connecting()} fallback={<Symbol size={20}>network_ping</Symbol>}>
              {/* ping shows when you hover the bars, not the whole line */}
              <span
                class="bars"
                aria-label={pingTip()}
                use:floating={{ tooltip: { placement: "top", content: pingTip() } }}
              >
                <i />
                <i />
                <i />
              </span>
            </Show>
            <Switch fallback={<Trans>Voice connected</Trans>}>
              <Match when={voice.state() === "RECONNECTING"}>
                <Trans>Reconnecting…</Trans>
              </Match>
              <Match when={connecting()}>
                <Trans>Connecting…</Trans>
              </Match>
            </Switch>
            <Show when={!connecting() && voice.channel()}>{channel =>
              <VoiceTime channel={channel()} userId={client().user?.id} />
            }</Show>
          </button>
          <button
            class="icon"
            aria-label={t`Voice settings`}
            use:floating={{ tooltip: { placement: "top", content: t`Voice settings` } }}
            onClick={() => openModal({ type: "settings", config: "user", context: { page: "voice" } })}
          >
            <Symbol size={18}>graphic_eq</Symbol>
          </button>
          <button
            class="icon leave"
            aria-label={t`Disconnect`}
            use:floating={{ tooltip: { placement: "top", content: t`Disconnect` } }}
            onClick={() => voice.disconnect()}
          >
            <Symbol size={20} fill>call_end</Symbol>
          </button>
        </div>

        <button class="where" onClick={goToChannel}>
          {where()}
        </button>

        <Show when={roomView()}>
          <span class="room">
            <Symbol size={15}>view_in_ar</Symbol>
            <Trans>In the 3D Room</Trans>
          </span>
        </Show>

        <div class="actions">
          <button
            data-on={voice.video() ? "" : undefined}
            aria-label={voice.video() ? t`Turn off camera` : t`Turn on camera`}
            use:floating={{
              tooltip: { placement: "top", content: voice.video() ? t`Turn off camera` : t`Turn on camera` },
            }}
            onClick={() => voice.toggleCamera()}
          >
            <Symbol size={20} fill={voice.video()}>
              {voice.video() ? "videocam" : "videocam_off"}
            </Symbol>
          </button>
          <button
            data-on={voice.screenshare() ? "" : undefined}
            aria-label={voice.screenshare() ? t`Stop sharing` : t`Share your screen`}
            use:floating={{
              tooltip: { placement: "top", content: voice.screenshare() ? t`Stop sharing` : t`Share your screen` },
            }}
            onClick={() => voice.toggleScreenshare()}
          >
            <Symbol size={20} fill={voice.screenshare()}>
              {voice.screenshare() ? "stop_screen_share" : "screen_share"}
            </Symbol>
          </button>
          <button
            aria-label={t`Invite to voice`}
            disabled={!voice.channel()?.server}
            use:floating={{ tooltip: { placement: "top", content: t`Invite to voice` } }}
            onClick={() => voice.channel()?.server && openModal({ type: "create_invite", channel: voice.channel()! })}
          >
            <Symbol size={20}>person_add</Symbol>
          </button>
          <button
            aria-label={t`Go to channel`}
            use:floating={{ tooltip: { placement: "top", content: t`Go to channel` } }}
            onClick={goToChannel}
          >
            <Symbol size={20}>forum</Symbol>
          </button>
        </div>
      </Card>
    </Show>
  );
}

const GREEN = "#10b981";

const Card = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    // top half of one card with the user panel underneath
    margin: "0 8px",
    padding: "10px 8px 8px 10px",
    borderRadius: "16px 16px 0 0",
    background: "color-mix(in srgb, var(--md-sys-color-surface-container-high) 94%, transparent)",
    backdropFilter: "blur(14px)",
    boxShadow:
      "0 -8px 24px -12px rgba(0, 0, 0, 0.45), inset 1px 1px 0 color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent), inset -1px 0 0 color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    borderBottom: "1px solid var(--gangio-divider)",
    animation: "gangioMenuRise 0.24s cubic-bezier(.23, 1, .32, 1) both",
    transformOrigin: "bottom center",
    // stacked under the game card: one continuous card
    "[data-game-now] + &": { borderRadius: 0 },
    "& .top": { display: "flex", alignItems: "center", gap: "4px" },
    "& .state": {
      flex: 1,
      minWidth: 0,
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "2px 4px 2px 0",
      border: "none",
      borderRadius: "8px",
      background: "none",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      color: GREEN,
      textAlign: "left",
      "&:hover": { textDecoration: "underline" },
    },
    "& .ping": {
      fontSize: "11px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface-variant)",
      fontVariantNumeric: "tabular-nums",
    },
    // three signal bars: lit ones take the quality colour
    "& .bars": { display: "inline-flex", alignItems: "flex-end", gap: "2px", height: "14px", width: "18px" },
    "& .bars i": {
      width: "4px",
      borderRadius: "1px",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 22%, transparent)",
    },
    "& .bars i:nth-child(1)": { height: "6px" },
    "& .bars i:nth-child(2)": { height: "10px" },
    "& .bars i:nth-child(3)": { height: "14px" },
    "&[data-connecting] .state, & .state[data-bars='0']": { color: "#f59e0b" },
    "& .state[data-bars='3'] .bars i": { background: GREEN },
    "& .state[data-bars='2'] .bars i:nth-child(-n+2)": { background: "#facc15" },
    "& .state[data-bars='1'] .bars i:nth-child(1)": { background: "#e5484d" },
    "& .state[data-bars='1']": { color: "#f59e0b" },
    "&[data-connecting] .state svg, &[data-connecting] .state span:first-child": {
      animation: "gangioBlink 1.2s ease-in-out infinite",
    },
    "& .icon": {
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "background-color var(--transitions-fast), color var(--transitions-fast)",
      "&:hover": {
        color: "var(--md-sys-color-on-surface)",
        background: "color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)",
      },
    },
    "& .icon.leave:hover": { color: "white", background: "#ef4444" },
    "& .room": {
      alignSelf: "flex-start",
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      padding: "2px 8px 2px 6px",
      borderRadius: "999px",
      fontSize: "12px",
      fontWeight: 700,
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
    "& .where": {
      alignSelf: "flex-start",
      maxWidth: "100%",
      padding: 0,
      border: "none",
      background: "none",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      color: "var(--md-sys-color-on-surface-variant)",
      overflow: "hidden",
      whiteSpace: "nowrap",
      textOverflow: "ellipsis",
      "&:hover": { color: "var(--md-sys-color-on-surface)", textDecoration: "underline" },
    },
    "& .actions": { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "6px" },
    "& .actions button": {
      display: "grid",
      placeItems: "center",
      height: "32px",
      border: "1px solid var(--gangio-divider)",
      borderRadius: "8px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container)",
      transition:
        "background-color var(--transitions-fast), color var(--transitions-fast), transform 0.12s cubic-bezier(.23, 1, .32, 1)",
      "&:hover": {
        color: "var(--md-sys-color-on-surface)",
        background: "var(--md-sys-color-surface-container-highest)",
      },
      "&:active": { transform: "scale(0.94)" },
      "&:disabled": { opacity: 0.4, cursor: "default", transform: "none" },
      "&[data-on]": {
        color: "var(--md-sys-color-on-primary)",
        background: "var(--md-sys-color-primary)",
        borderColor: "transparent",
      },
    },
  },
});
