import { For, Show } from "solid-js";
import {
  TrackReference,
  VideoTrack,
  isTrackReference,
  useIsMuted,
  useIsSpeaking,
  useTracks,
} from "solid-livekit-components";

import { useLingui } from "@lingui-solid/solid/macro";
import { Participant, Track } from "livekit-client";
import type { TrackReferenceOrPlaceholder } from "@livekit/components-core";
import { styled } from "styled-system/jsx";

import { useUser } from "@revolt/markdown/users";
import { useNavigate } from "@revolt/routing";
import { useVoice } from "@revolt/rtc";
import { Avatar } from "@revolt/ui/components/design";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { VoiceCallCardActions } from "./VoiceCallCardActions";
import { VoiceCallCardStatus } from "./VoiceCallCardStatus";

/**
 * Small floating call card shown while the call's channel is not open
 */
export function VoiceCallCardPiP() {
  const navigate = useNavigate();
  const voice = useVoice();
  const { t } = useLingui();

  const mics = useTracks(
    [{ source: Track.Source.Microphone, withPlaceholder: true }],
    { onlySubscribed: false },
  );

  const videos = useTracks(
    [
      { source: Track.Source.ScreenShare, withPlaceholder: false },
      { source: Track.Source.Camera, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );

  /**
   * Someone else's screen first, then someone else's camera.
   * Our own screen is never previewed (it would mirror the screen back).
   */
  const preview = () => {
    const remote = videos().filter(
      (ref: TrackReferenceOrPlaceholder) =>
        isTrackReference(ref) &&
        !ref.participant.isLocal &&
        !ref.publication.isMuted,
    ) as TrackReference[];
    return (
      remote.find((ref) => ref.source === Track.Source.ScreenShare) ??
      remote[0]
    );
  };

  const open = () => {
    const channel = voice.channel();
    if (channel) navigate(channel.path);
  };

  // the sidebar's voice card covers audio-only calls; this only pops up to show a screen or camera
  return (
    <Show when={preview()}>
    <MiniCard onClick={open}>
      <Header>
        <Symbol size={18}>volume_up</Symbol>
        <span class="name">{voice.channel()?.name}</span>
        <a
          href={voice.channel()?.path}
          class="go"
          title={t`Go to channel`}
          onClick={(e) => e.stopPropagation()}
        >
          <Symbol size={18}>open_in_new</Symbol>
        </a>
      </Header>

      <Show
        when={preview()}
        fallback={
          <People>
            <For each={mics().slice(0, 6)}>
              {(ref) => <Person participant={ref.participant} />}
            </For>
            <Show when={mics().length > 6}>
              <span class="more">+{mics().length - 6}</span>
            </Show>
          </People>
        }
      >
        {(ref) => (
          <Preview>
            <VideoTrack
              trackRef={ref()}
              manageSubscription={true}
              style={{ width: "100%", height: "100%", "object-fit": "contain" }}
            />
            <Show when={ref().source === Track.Source.ScreenShare}>
              <span class="live">{t`LIVE`}</span>
            </Show>
          </Preview>
        )}
      </Show>

      <VoiceCallCardStatus />
      <div onClick={(e) => e.stopPropagation()}>
        <VoiceCallCardActions size="xs" />
      </div>
    </MiniCard>
    </Show>
  );
}

function Person(props: { participant: Participant }) {
  const user = useUser(props.participant.identity);
  const isSpeaking = useIsSpeaking(props.participant);
  const isMuted = useIsMuted({
    participant: props.participant,
    source: Track.Source.Microphone,
  });

  return (
    <PersonIcon speaking={isSpeaking()} title={user().username}>
      <Avatar
        size={36}
        src={user().avatar}
        fallback={user().username}
        interactive={false}
      />
      <Show when={isMuted()}>
        <span class="muted">
          <Symbol size={12}>mic_off</Symbol>
        </span>
      </Show>
    </PersonIcon>
  );
}

const MiniCard = styled("div", {
  base: {
    userSelect: "none",
    pointerEvents: "all",
    cursor: "pointer",
    width: "100%",
    height: "100%",
    overflow: "hidden",

    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    gap: "var(--gap-sm)",
    padding: "var(--gap-md)",

    borderRadius: "var(--borderRadius-lg)",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow:
      "0 0 0 1px var(--md-sys-color-outline-variant), 0 8px 24px rgba(0,0,0,0.18)",

    "& > :last-child": { alignSelf: "center" },
  },
});

const Header = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "var(--gap-sm)",
    minWidth: 0,
    fontWeight: 600,
    fontSize: "14px",
    color: "var(--md-sys-color-on-surface-variant)",

    "& .name": {
      flex: 1,
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      color: "var(--md-sys-color-on-surface)",
    },

    "& .go": {
      display: "grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      borderRadius: "50%",
      color: "inherit",
      _hover: {
        color: "var(--md-sys-color-primary)",
        background: "var(--md-sys-color-surface-container-highest)",
      },
    },
  },
});

const Preview = styled("div", {
  base: {
    position: "relative",
    flex: 1,
    minHeight: 0,
    borderRadius: "var(--borderRadius-md)",
    overflow: "hidden",
    background: "#000",

    "& .live": {
      position: "absolute",
      top: "6px",
      left: "6px",
      padding: "1px 6px",
      borderRadius: "4px",
      fontSize: "10px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-error)",
      background: "var(--md-sys-color-error)",
    },
  },
});

const People = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: "var(--gap-sm)",

    "& .more": {
      fontSize: "12px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface-variant)",
    },
  },
});

const PersonIcon = styled("div", {
  base: {
    position: "relative",
    display: "grid",
    borderRadius: "50%",
    transition: "box-shadow 0.2s ease",

    "& .muted": {
      position: "absolute",
      right: "-2px",
      bottom: "-2px",
      display: "grid",
      placeItems: "center",
      width: "16px",
      height: "16px",
      borderRadius: "50%",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
  },
  variants: {
    speaking: {
      true: {
        boxShadow: "0 0 0 2px var(--md-sys-color-primary)",
      },
    },
  },
});
