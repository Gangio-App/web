import { For, Show, onCleanup, splitProps } from "solid-js";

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
import { activityFor, frameFor, watchActivity } from "@revolt/common/lib/gangio";
import { useUser } from "@revolt/markdown/users";
import { InRoom } from "@revolt/rtc";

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
      <VariantLive />
    </InRoom>
  );
}

/**
 * Use API as the source of truth
 */
function VariantLive() {
  const tracks = useTracks(
    [{ source: Track.Source.Camera, withPlaceholder: true }],
    { onlySubscribed: false },
  );

  return (
    <Base>
      <TrackLoop tracks={tracks}>{() => <ParticipantLive />}</TrackLoop>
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
          {(participant) => <ParticipantPreview participant={participant} />}
        </For>
      </Base>
    </Show>
  );
}

/**
 * Live variant of participant
 */
function ParticipantLive() {
  const participant = useEnsureParticipant();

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
      deafened={false}
      camera={false}
      screenshare={false}
      isLive
    />
  );
}

/**
 * Preview variant of participant
 */
function ParticipantPreview(props: { participant: VoiceParticipant }) {
  return (
    <CommonUser
      userId={props.participant.userId}
      speaking={false}
      muted={!props.participant.isPublishing()}
      deafened={!props.participant.isReceiving()}
      camera={props.participant.isCamera()}
      screenshare={props.participant.isScreensharing()}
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
  const activity = () => {
    if (!iconProps.screenshare) return undefined;
    const a = activityFor(rest.userId, client().user?.id);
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

  return (
    <div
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
            <i class="live" />
            {activity()}
          </PreviewActivity>
        </Show>
      </PreviewName>
      <Row gap="sm">
        <VoiceStatefulUserIcons {...iconProps} userId={rest.userId} />
      </Row>
    </div>
  );
}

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
    borderRadius: "var(--borderRadius-md)",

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
          boxShadow: "0 0 0 2px var(--md-sys-color-primary), 0 0 10px 1px color-mix(in srgb, var(--md-sys-color-primary) 55%, transparent)",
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
