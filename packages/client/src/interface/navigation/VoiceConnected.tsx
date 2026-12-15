import { Match, Show, Switch } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useVoice } from "@revolt/rtc";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { roomView } from "@revolt/rtc/room/view";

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

  return (
    <Show when={voice.channel()}>
      <Card data-connecting={connecting() ? "" : undefined}>
        <div class="top">
          <span class="state">
            <Symbol size={20}>{connecting() ? "network_ping" : "wifi_tethering"}</Symbol>
            <Switch fallback={<Trans>Voice connected</Trans>}>
              <Match when={voice.state() === "RECONNECTING"}>
                <Trans>Reconnecting…</Trans>
              </Match>
              <Match when={connecting()}>
                <Trans>Connecting…</Trans>
              </Match>
            </Switch>
          </span>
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
      fontSize: "14px",
      fontWeight: 700,
      color: GREEN,
    },
    "&[data-connecting] .state": { color: "#f59e0b" },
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
