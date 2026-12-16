import { Match, Show, Switch } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { Channel } from "stoat.js";
import { styled } from "styled-system/jsx";

import { Text } from "../../../design";

interface Props {
  /**
   * Channel information
   */
  channel: Channel;
}

import MdPersonAddAlt from "@material-design-icons/svg/outlined/person_add_alt.svg?component-solid";
import MdBlock from "@material-design-icons/svg/outlined/block.svg?component-solid";
import MdReport from "@material-design-icons/svg/outlined/report.svg?component-solid";
import { Button } from "../../../design";
import { Row, Column } from "../../../layout";
import { iconSize } from "../../../utils";
import { useModals } from "@revolt/modal";
import { useClient } from "@revolt/client";
import { threadInfo } from "@revolt/common/lib/threads";
import { Avatar } from "../../../design";
import { Symbol } from "../../../utils/Symbol";

/**
 * Mark the beginning of a conversation: what kind of place this is, then its name
 */
export function ConversationStart(props: Props) {
  const { openModal } = useModals();
  const client = useClient();

  const thread = () => threadInfo(props.channel);
  const kind = () =>
    thread()
      ? "thread"
      : props.channel.type === "SavedMessages"
        ? "notes"
        : props.channel.type === "DirectMessage"
          ? "dm"
          : props.channel.type === "Group"
            ? "group"
            : props.channel.isVoice
              ? "voice"
              : "text";
  const icon = () =>
    ({ thread: "forum", notes: "bookmark", group: "group", voice: "volume_up", text: "tag", dm: "person" })[kind()];
  const name = () => props.channel.name ?? props.channel.recipient?.displayName ?? props.channel.recipient?.username;

  return (
    <Base>
      <span class="mark">
        <Show
          when={kind() === "dm" && props.channel.recipient}
          fallback={<Symbol size={36}>{icon()}</Symbol>}
        >
          <Avatar src={props.channel.recipient!.animatedAvatarURL} size={68} />
        </Show>
      </span>
      <Text class="headline" size="large">
        <Switch fallback={name()}>
          <Match when={kind() === "text"}>
            <Trans>Welcome to #{name()}</Trans>
          </Match>
          <Match when={kind() === "notes"}>
            <Trans>Saved notes</Trans>
          </Match>
        </Switch>
      </Text>
      <Text class="body" size="medium">
        <Switch fallback={<Trans>This is the start of your conversation.</Trans>}>
          <Match when={kind() === "thread"}>
            <Trans>Thread started by {client().users.get(thread()!.creator)?.displayName ?? "…"}</Trans>
          </Match>
          <Match when={kind() === "notes"}>
            <Trans>This is the start of your notes. Only you can see them.</Trans>
          </Match>
          <Match when={kind() === "text"}>
            <Trans>This is the start of the #{name()} channel.</Trans>
          </Match>
          <Match when={kind() === "voice"}>
            <Trans>This is the chat of the {name()} voice channel. Share links and talk here while you're in the call.</Trans>
          </Match>
          <Match when={kind() === "dm"}>
            <Trans>This is the start of your messages with {name()}.</Trans>
          </Match>
          <Match when={kind() === "group"}>
            <Trans>This is the start of the {name()} group.</Trans>
          </Match>
        </Switch>
      </Text>

      <Show
        when={
          props.channel.type === "DirectMessage" &&
          props.channel.recipient &&
          props.channel.recipient.relationship !== "Friend" &&
          !props.channel.recipient.bot
        }
      >
        <div style={{ "margin-top": "16px" }}>
          <Text class="body" size="small">
            <Trans>You are not friends with this user.</Trans>
          </Text>
          <Row gap="md" style={{ "margin-top": "8px" }}>
            <Button
              size="sm"
              onPress={() => props.channel.recipient!.addFriend()}
            >
              <MdPersonAddAlt {...iconSize(16)} />
              <Trans>Add Friend</Trans>
            </Button>
            <Button
              size="sm"
              variant="tonal"
              onPress={() => props.channel.recipient!.blockUser()}
            >
              <MdBlock {...iconSize(16)} />
              <Trans>Block user</Trans>
            </Button>
            <Button
              size="sm"
              variant="_error"
              onPress={() => {
                openModal({
                  type: "report_content",
                  target: props.channel.recipient!,
                  client: client(),
                });
              }}
            >
              <MdReport {...iconSize(16)} />
              <Trans>Report</Trans>
            </Button>
          </Row>
        </div>
      </Show>
    </Base>
  );
}

/**
 * Base styles
 */
const Base = styled("div", {
  base: {
    display: "flex",
    userSelect: "none",
    flexDirection: "column",
    gap: "6px",
    margin: "24px 16px 12px 16px",

    color: "var(--md-sys-color-on-surface)",
    "& .mark": {
      display: "grid",
      placeItems: "center",
      width: "68px",
      height: "68px",
      marginBottom: "8px",
      borderRadius: "50%",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .headline": { fontWeight: 800, letterSpacing: "-0.01em" },
    "& > .body": { color: "var(--md-sys-color-on-surface-variant)" },
  },
});
