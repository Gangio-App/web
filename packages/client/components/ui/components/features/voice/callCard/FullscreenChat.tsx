import { Suspense, lazy } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import type { Channel } from "stoat.js";
import { styled } from "styled-system/jsx";

import { DraftMessages, Messages } from "@revolt/app";
import { useClient } from "@revolt/client";
import { TypingIndicator } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

const MessageComposition = lazy(() =>
  import("../../../../../../src/interface/channels/text/Composition").then((m) => ({
    default: m.MessageComposition,
  })),
);

/**
 * Normal channel chat panel for fullscreen mode (lazy-loaded to avoid
 * circular imports between the voice stage and messaging components).
 */
export function FullscreenChat(props: { channel: Channel; onClose: () => void }) {
  const client = useClient();
  const { t } = useLingui();
  let jumpToBottomRef: ((nearby?: string) => void) | undefined;

  return (
    <ChatContainer
      onClick={(e: MouseEvent) => e.stopPropagation()}
      onDblClick={(e: MouseEvent) => e.stopPropagation()}
      onKeyDown={(e: KeyboardEvent) => e.stopPropagation()}
    >
      <ChatHeader>
        <Symbol size={18}>chat</Symbol>
        <ChatTitle>{props.channel.name || t`Chat`}</ChatTitle>
        <button
          type="button"
          class="close-btn"
          aria-label={t`Close chat`}
          onClick={props.onClose}
        >
          <Symbol size={18}>close</Symbol>
        </button>
      </ChatHeader>
      <ChatMessages>
        <Messages
          channel={props.channel}
          lastReadId={() => undefined}
          highlightedMessageId={() => undefined}
          clearHighlightedMessage={() => {}}
          jumpToBottomRef={(fn) => (jumpToBottomRef = fn)}
          pendingMessages={(pendingProps) => (
            <DraftMessages
              channel={props.channel}
              tail={pendingProps.tail}
              sentIds={pendingProps.ids}
            />
          )}
          typingIndicator={
            <TypingIndicator
              users={props.channel.typing}
              ownId={client().user!.id}
            />
          }
        />
      </ChatMessages>
      <ChatComposer>
        <Suspense>
          <MessageComposition
            channel={props.channel}
            onMessageSend={() => jumpToBottomRef?.()}
          />
        </Suspense>
      </ChatComposer>
    </ChatContainer>
  );
}

const ChatContainer = styled("div", {
  base: {
    width: "360px",
    maxWidth: "42vw",
    height: "100%",
    flexShrink: 0,
    background: "var(--gangio-chat, #16181f)",
    borderLeft: "1px solid rgba(255, 255, 255, 0.08)",
    display: "flex",
    flexDirection: "column",
    zIndex: 30,
    color: "var(--md-sys-color-on-surface)",
  },
});

const ChatHeader = styled("div", {
  base: {
    flexShrink: 0,
    height: "48px",
    padding: "0 14px",
    borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    color: "var(--md-sys-color-on-surface)",
    "& .close-btn": {
      marginLeft: "auto",
      width: "28px",
      height: "28px",
      borderRadius: "8px",
      border: "none",
      display: "grid",
      placeItems: "center",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: {
        color: "var(--md-sys-color-on-surface)",
        background: "rgba(255, 255, 255, 0.08)",
      },
    },
  },
});

const ChatTitle = styled("div", {
  base: {
    fontWeight: 700,
    fontSize: "14px",
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const ChatMessages = styled("div", {
  base: {
    position: "relative",
    flex: 1,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  },
});

const ChatComposer = styled("div", {
  base: {
    flexShrink: 0,
    paddingTop: "4px",
  },
});
