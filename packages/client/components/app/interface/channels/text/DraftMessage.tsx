import { For, Match, Show, Switch } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import type { Channel } from "stoat.js";
import { styled } from "styled-system/jsx";

import MdClose from "@material-design-icons/svg/outlined/close.svg?component-solid";

import { useClient, useUser } from "@revolt/client";
import { Markdown } from "@revolt/markdown";
import { userInformation } from "@revolt/markdown/users";
import { useState } from "@revolt/state";
import type { UnsentMessage } from "@revolt/state/stores/Draft";
import {
  Avatar,
  MessageContainer,
  MessageReply,
  SizedContent,
  Text,
  Username,
  iconSize,
} from "@revolt/ui";

import { DraftMessageContextMenu } from "../../../menus/DraftMessageContextMenu";

interface Props {
  draft: UnsentMessage;
  channel: Channel;
  tail?: boolean;
}

/**
 * Unsent message preview
 */
export function DraftMessage(props: Props) {
  const user = useUser();
  const state = useState();
  const client = useClient();
  const userInfo = () => userInformation(user(), props.channel.server?.member);

  return (
    <MessageContainer
      tail={
        props.tail && (!props.draft.replies || props.draft.replies.length === 0)
      }
      avatar={<Avatar src={userInfo().avatar} size={36} />}
      timestamp={
        props.draft.status === "sending" ? (
          <Trans>Sending...</Trans>
        ) : props.draft.status === "failed" ? (
          <Trans>Failed to send</Trans>
        ) : (
          <Trans>Waiting for connection...</Trans>
        )
      }
      sendStatus={props.draft.status === "failed" ? "failed" : "sending"}
      username={<Username username={userInfo().username} />}
      header={
        <For each={props.draft.replies}>
          {(reply) => (
            <MessageReply
              message={client().messages.get(reply.id)}
              mention={reply.mention}
            />
          )}
        </For>
      }
      contextMenu={() => (
        <DraftMessageContextMenu draft={props.draft} channel={props.channel} />
      )}
      compact={state.settings.getValue("appearance:compact_mode")}
    >
      <BreakText>
        <Markdown content={props.draft.content!} />
      </BreakText>
      <For each={props.draft.files}>
        {(id) => {
          const file = state.draft.getFile(id);

          return (
            <>
              <UploadRow>
                <Text class="label">
                  Uploading file `{file.file.name}`...{" "}
                  {(file.uploadProgress[0]() * 100).toFixed()}%
                </Text>
                <Show
                  when={
                    props.draft.status === "sending" ||
                    props.draft.status === "waiting"
                  }
                >
                  <CancelUpload
                    type="button"
                    onClick={() =>
                      state.draft.cancelSend(
                        props.channel,
                        props.draft.idempotencyKey,
                      )
                    }
                  >
                    <MdClose {...iconSize(14)} />
                    <Trans>Cancel</Trans>
                  </CancelUpload>
                </Show>
              </UploadRow>
              <Switch>
                <Match when={file.dimensions}>
                  <SizedContent
                    width={file.dimensions![0]}
                    height={file.dimensions![1]}
                  >
                    <img src={file.dataUri} />
                  </SizedContent>
                </Match>
              </Switch>
            </>
          );
        }}
      </For>
    </MessageContainer>
  );
}

/**
 * Break all text and prevent overflow from math blocks
 */
const BreakText = styled("div", {
  base: {
    wordBreak: "break-word",

    "& .math": {
      overflowX: "auto",
      overflowY: "hidden",
      maxHeight: "100vh",
    },
  },
});

const UploadRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flexWrap: "wrap",
  },
});

const CancelUpload = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    padding: "2px 8px",
    borderRadius: "6px",
    border: "none",
    cursor: "pointer",
    font: "inherit",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--md-sys-color-error)",
    fill: "var(--md-sys-color-error)",
    background: "color-mix(in srgb, var(--md-sys-color-error) 14%, transparent)",
    transition: "background 0.15s ease",
    "&:hover": {
      background: "color-mix(in srgb, var(--md-sys-color-error) 24%, transparent)",
    },
  },
});
