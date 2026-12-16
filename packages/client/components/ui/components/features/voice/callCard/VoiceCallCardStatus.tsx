import { Match, Show, Switch } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Channel } from "stoat.js";
import { useTracks } from "solid-livekit-components";
import { Track } from "livekit-client";

import { useVoice } from "@revolt/rtc";
import { Tooltip } from "@revolt/ui/components/floating/Tooltip";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

export function VoiceCallCardStatus(props: { channel?: Channel }) {
  const voice = useVoice();
  const { t } = useLingui();
  const secure = () => voice.encryption()?.secure();
  const lockTip = () => {
    const code = voice.encryption()?.safetyCode() ?? "";
    return t`End-to-end encrypted. Safety code: ${code}`;
  };
  const tracks = useTracks(
    [{ source: Track.Source.Microphone, withPlaceholder: false }],
    { onlySubscribed: false }
  );

  const isRinging = () => 
    voice.state() === "CONNECTED" && 
    props.channel?.type === "DirectMessage" && 
    tracks().length <= 1;

  return (
    <Status status={voice.state()}>
      <Switch>
        <Match when={isRinging()}>
          <Symbol>wifi_tethering</Symbol> <Trans>Ringing...</Trans>
        </Match>
        <Match when={voice.state() === "CONNECTED"}>
          {/* the sidebar card already says you're connected (with ping):
              here only the lock, which carries the safety code */}
          <Show when={secure()}>
            <Tooltip content={lockTip()} placement="top">
              <span class="lock" aria-label={t`End-to-end encrypted`}>
                <Symbol size={16}>lock</Symbol>
              </span>
            </Tooltip>
          </Show>
        </Match>
        <Match when={voice.state() === "CONNECTING"}>
          <Symbol>wifi_tethering</Symbol> <Trans>Connecting</Trans>
        </Match>
        <Match when={voice.state() === "DISCONNECTED"}>
          <Symbol>wifi_tethering_error</Symbol> <Trans>Disconnected</Trans>
        </Match>
        <Match when={voice.state() === "RECONNECTING"}>
          <Symbol>wifi_tethering</Symbol> <Trans>Reconnecting</Trans>
        </Match>
      </Switch>
    </Status>
  );
}
const Status = styled("div", {
  base: {
    flexShrink: 0,
    gap: "var(--gap-md)",

    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    "& .lock": { display: "inline-grid", placeItems: "center", cursor: "help" },
  },
  variants: {
    status: {
      READY: {},
      CONNECTED: {
        color: "var(--md-sys-color-primary)",
      },
      CONNECTING: {
        color: "var(--md-sys-color-outline)",
      },
      DISCONNECTED: {
        color: "var(--md-sys-color-outline)",
      },
      RECONNECTING: {
        color: "var(--md-sys-color-outline)",
      },
    },
  },
});
