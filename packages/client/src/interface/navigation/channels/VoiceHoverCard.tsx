import { For, Show, createMemo, onCleanup } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { Channel, VoiceParticipant } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { activityFor, watchActivity } from "@revolt/common/lib/gangio";
import { Avatar } from "@revolt/ui/components/design";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { VoiceTime } from "../../VoiceTime";

const SHOWN = 8;

/**
 * Hover card for a voice channel in the sidebar: how long the call has been
 * going, who's in it and what each person is doing.
 */
export function VoiceHoverCard(props: { channel: Channel }) {
  const { t } = useLingui();
  const people = createMemo(() =>
    [...props.channel.voiceParticipants.values()].sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime()),
  );
  const sharing = () => people().filter((p) => p.isScreensharing()).length;

  return (
    <Card>
      <div class="head">
        <Symbol size={18}>volume_up</Symbol>
        <span class="title">{props.channel.name}</span>
        <VoiceTime channel={props.channel} />
      </div>
      <div class="sub">
        {people().length === 1 ? t`1 person in voice` : t`${people().length} people in voice`}
        <Show when={sharing()}>
          <span class="live">
            <Symbol size={13}>screen_share</Symbol>
            {sharing() === 1 ? t`1 sharing` : t`${sharing()} sharing`}
          </span>
        </Show>
      </div>
      <div class="list">
        <For each={people().slice(0, SHOWN)}>{(p) => <Person participant={p} channel={props.channel} />}</For>
      </div>
      <Show when={people().length > SHOWN}>
        <div class="more">{t`and ${people().length - SHOWN} more`}</div>
      </Show>
    </Card>
  );
}

function Person(props: { participant: VoiceParticipant; channel: Channel }) {
  const { t } = useLingui();
  const client = useClient();
  // eslint-disable-next-line solid/reactivity
  onCleanup(watchActivity(props.participant.userId));

  const user = () => client().users.get(props.participant.userId);
  const member = () =>
    props.channel.serverId
      ? client().serverMembers.getByKey({ server: props.channel.serverId, user: props.participant.userId })
      : undefined;
  const name = () => member()?.nickname ?? user()?.displayName ?? user()?.username ?? t`Unknown user`;
  const avatar = () => member()?.animatedAvatarURL ?? user()?.animatedAvatarURL;

  const activity = () => {
    const a = activityFor(props.participant.userId, client().user?.id);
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
    <div class="person">
      <Avatar size={28} src={avatar()} fallback={name()} />
      <div class="who">
        <span class="name">{name()}</span>
        <Show when={activity()}>
          <span class="act">{activity()}</span>
        </Show>
      </div>
      <span class="icons">
        <Show when={props.participant.isScreensharing()}>
          <span class="tag">{t`LIVE`}</span>
        </Show>
        <Show when={props.participant.isCamera()}>
          <Symbol size={15}>videocam</Symbol>
        </Show>
        <Show when={!props.participant.isReceiving()}>
          <Symbol size={15} class="off">headset_off</Symbol>
        </Show>
        <Show when={props.participant.isReceiving() && !props.participant.isPublishing()}>
          <Symbol size={15} class="off">mic_off</Symbol>
        </Show>
      </span>
    </div>
  );
}

const Card = styled("div", {
  base: {
    width: "260px",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "4px 2px",
    textAlign: "start",
    "& .head": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      fontWeight: 700,
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface)",
    },
    "& .title": { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .sub": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      fontSize: "12px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .live": { display: "inline-flex", alignItems: "center", gap: "3px", color: "#e5484d", fontWeight: 600 },
    "& .list": { display: "flex", flexDirection: "column", gap: "6px" },
    "& .person": { display: "flex", alignItems: "center", gap: "8px", minWidth: 0 },
    "& .who": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", lineHeight: 1.25 },
    "& .name": {
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& .act": {
      fontSize: "11.5px",
      color: "var(--md-sys-color-on-surface-variant)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& .icons": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      flexShrink: 0,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .icons .off": { color: "#e5484d" },
    "& .tag": {
      fontSize: "10px",
      fontWeight: 800,
      letterSpacing: "0.04em",
      padding: "1px 5px",
      borderRadius: "4px",
      color: "#fff",
      background: "#e5484d",
    },
    "& .more": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)", paddingInlineStart: "36px" },
  },
});
