import { For, Show } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Channel, VoiceParticipant } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useUser } from "@revolt/markdown/users";
import { useVoice } from "@revolt/rtc";
import { Avatar } from "@revolt/ui/components/design";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import type { StageChat } from "./VoiceCallCard";

/**
 * Join screen: a live preview of who is in the channel and what they're doing
 */
export function VoiceCallCardPreview(props: { channel: Channel; chat?: StageChat }) {
  const voice = useVoice();
  const { t } = useLingui();

  const people = () => [...props.channel.voiceParticipants.values()];
  const busyElsewhere = () => voice.state() !== "READY";
  const locked = () => !props.channel.havePermission("Connect");

  return (
    <Screen data-voice-preview="">
      <Show when={props.chat}>
        {(chat) => (
          <ChatButton
            type="button"
            data-open={chat().open() ? "" : undefined}
            title={chat().open() ? t`Hide chat` : t`Show chat`}
            onClick={() => chat().toggle()}
          >
            <Symbol size={20}>chat</Symbol>
            <Show when={chat().unread?.()}>
              <span class="dot">{(chat().unread?.() ?? 0) > 99 ? "99+" : chat().unread?.()}</span>
            </Show>
          </ChatButton>
        )}
      </Show>

      <div class="center">
        <Show
          when={people().length}
          fallback={
            <div class="empty">
              <span class="icon">
                <Symbol size={40}>headphones</Symbol>
              </span>
            </div>
          }
        >
          <Tiles data-count={Math.min(people().length, 6)}>
            <For each={people().slice(0, 6)}>
              {(participant) => <PreviewTile participant={participant} />}
            </For>
          </Tiles>
          <Show when={people().length > 6}>
            <div class="more">
              <Trans>and {people().length - 6} more</Trans>
            </div>
          </Show>
        </Show>

        <h2>{props.channel.name}</h2>
        <p>
          <Show
            when={people().length}
            fallback={<Trans>No one is here yet. Start the hangout.</Trans>}
          >
            {(() => {
              const count = people().length;
              return <Trans>{count} in voice</Trans>;
            })()}
          </Show>
        </p>

        <Show
          when={!locked()}
          fallback={
            <div class="locked">
              <Symbol size={18}>lock</Symbol>
              <Trans>This channel is locked. Someone who can move members can bring you in.</Trans>
            </div>
          }
        >
          <button
            type="button"
            class="join"
            onClick={() => voice.connect(props.channel)}
          >
            <Symbol size={20}>call</Symbol>
            <Show when={busyElsewhere()} fallback={<Trans>Join Voice</Trans>}>
              <Trans>Switch to this channel</Trans>
            </Show>
          </button>
        </Show>
      </div>
    </Screen>
  );
}

function PreviewTile(props: { participant: VoiceParticipant }) {
  const user = useUser(props.participant.userId);

  return (
    <Tile>
      <Avatar
        size={56}
        src={user().avatar}
        fallback={user().username}
        interactive={false}
      />
      <Show when={props.participant.isScreensharing()}>
        <span class="live">
          <Trans>LIVE</Trans>
        </span>
      </Show>
      <div class="name">
        <Show when={!props.participant.isPublishing()}>
          <Symbol size={14}>mic_off</Symbol>
        </Show>
        <Show when={props.participant.isCamera()}>
          <Symbol size={14}>videocam</Symbol>
        </Show>
        <span>{user().username}</span>
      </div>
    </Tile>
  );
}

const Screen = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    display: "grid",
    placeItems: "center",
    padding: "var(--gap-xl)",
    overflow: "auto",

    "& .center": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "var(--gap-md)",
      maxWidth: "640px",
      width: "100%",
      textAlign: "center",
    },

    "& .empty .icon": {
      display: "grid",
      placeItems: "center",
      width: "88px",
      height: "88px",
      borderRadius: "50%",
      color: "var(--md-sys-color-primary)",
      background: "var(--md-sys-color-surface-container-high)",
    },

    "& .more": {
      fontSize: "13px",
      color: "var(--md-sys-color-on-surface-variant)",
    },

    "& h2": {
      margin: "var(--gap-md) 0 0",
      fontSize: "24px",
      fontWeight: 800,
    },

    "& p": {
      margin: 0,
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface-variant)",
    },

    "& .locked": {
      marginTop: "var(--gap-md)",
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      padding: "10px 16px",
      borderRadius: "var(--borderRadius-lg)",
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
    },

    "& .join": {
      marginTop: "var(--gap-md)",
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "44px",
      padding: "0 24px",
      border: "none",
      borderRadius: "var(--borderRadius-full)",
      cursor: "pointer",
      font: "inherit",
      fontSize: "15px",
      fontWeight: 700,
      color: "#fff",
      background: "#10b981",
      transition: "filter 0.15s ease, transform 0.15s ease",
      _hover: { filter: "brightness(1.08)" },
      _active: { transform: "scale(0.97)" },
    },
  },
});

const Tiles = styled("div", {
  base: {
    display: "grid",
    gap: "var(--gap-md)",
    width: "100%",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",

    '&[data-count="1"]': { gridTemplateColumns: "minmax(0, 300px)", justifyContent: "center" },
    '&[data-count="2"]': { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
    '&[data-count="4"]': { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
  },
});

const Tile = styled("div", {
  base: {
    position: "relative",
    aspectRatio: "16/9",
    display: "grid",
    placeItems: "center",
    borderRadius: "var(--borderRadius-lg)",
    background: "var(--md-sys-color-surface-container-high)",

    "& .live": {
      position: "absolute",
      top: "8px",
      right: "8px",
      padding: "1px 6px",
      borderRadius: "4px",
      fontSize: "10px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-error)",
      background: "var(--md-sys-color-error)",
    },

    "& .name": {
      position: "absolute",
      left: "8px",
      bottom: "8px",
      maxWidth: "calc(100% - 16px)",
      display: "flex",
      alignItems: "center",
      gap: "4px",
      padding: "2px 8px",
      borderRadius: "var(--borderRadius-md)",
      fontSize: "12px",
      fontWeight: 600,
      color: "#fff",
      background: "rgba(0,0,0,0.5)",

      "& span": {
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      },
    },
  },
});

export const ChatButton = styled("button", {
  base: {
    position: "absolute",
    top: "var(--gap-md)",
    right: "var(--gap-md)",
    zIndex: 30,
    display: "grid",
    placeItems: "center",
    width: "40px",
    height: "40px",
    border: "none",
    borderRadius: "50%",
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    transition: "background 0.15s ease, color 0.15s ease",

    _hover: { background: "var(--md-sys-color-surface-container-highest)" },

    "&[data-open]": {
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },

    "& .dot": {
      position: "absolute",
      top: "-4px", right: "-5px", minWidth: "17px", height: "17px",
      padding: "0 4px", borderRadius: "10px", fontSize: "11px", fontWeight: 700,
      display: "grid", placeItems: "center", color: "var(--md-sys-color-on-error)",
      background: "var(--md-sys-color-error)",
      boxShadow: "0 0 0 2px var(--md-sys-color-surface-container-high)",
    },
  },
});
