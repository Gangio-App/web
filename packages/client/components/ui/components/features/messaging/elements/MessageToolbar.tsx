import { Show, createSignal, onCleanup } from "solid-js";

import { Message } from "stoat.js";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { MessageContextMenu } from "@revolt/app";
import { useUser } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { useLingui } from "@lingui-solid/solid/macro";
import { iconSize } from "@revolt/ui/components/utils";

import { NEW_THREAD_EVENT, isThread } from "@revolt/common/lib/threads";
import MdForum from "@material-design-icons/svg/outlined/forum.svg?component-solid";
import MdDelete from "@material-design-icons/svg/outlined/delete.svg?component-solid";
import MdEdit from "@material-design-icons/svg/outlined/edit.svg?component-solid";
import MdEmojiEmotions from "@material-design-icons/svg/outlined/emoji_emotions.svg?component-solid";
import MdMoreVert from "@material-design-icons/svg/outlined/more_vert.svg?component-solid";
import MdReply from "@material-design-icons/svg/outlined/reply.svg?component-solid";

import { startsWithPackPUA } from "@revolt/markdown/emoji/UnicodeEmoji";
import { CompositionMediaPicker } from "../composition";

export function MessageToolbar(props: { message?: Message }) {
  const user = useUser();
  const { t } = useLingui();
  const state = useState();
  const { openModal } = useModals();

  // keep the toolbar showing while its menu is open, so the menu stays put
  const [menuOpen, setMenuOpen] = createSignal(false);
  let closer: ((e: Event) => void) | undefined;
  const unlisten = () => {
    if (!closer) return;
    document.removeEventListener("mousedown", closer, true);
    document.removeEventListener("keydown", closer, true);
    closer = undefined;
  };
  onCleanup(unlisten);

  function keepOpen() {
    unlisten();
    setMenuOpen(true);
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      unlisten();
      // the menu handles the click first, then the toolbar can hide again
      setTimeout(() => setMenuOpen(false), 150);
    };
    // attach after this click so it doesn't close itself straight away
    setTimeout(() => {
      closer = close;
      document.addEventListener("mousedown", close, true);
      document.addEventListener("keydown", close, true);
    });
  }

  // todo: a11y for buttons; tabindex

  /**
   * Delete the message
   */
  function deleteMessage(ev: MouseEvent) {
    if (ev.shiftKey) {
      props.message?.delete();
    } else if (props.message) {
      openModal({
        type: "delete_message",
        message: props.message,
      });
    }
  }

  return (
    <Base class="Toolbar" data-open={menuOpen() ? "" : undefined}>
      <Show when={props.message?.channel?.havePermission("SendMessage")}>
        <div
          class={tool()}
          onClick={() => state.draft.addReply(props.message!, user()!.id)}
          use:floating={{ tooltip: { placement: "top", content: t`Reply` } }}
        >
          <MdReply {...iconSize(20)} />
        </div>
      </Show>
      <Show when={props.message?.channel?.havePermission("React")}>
        <CompositionMediaPicker
          onMessage={(content) =>
            props.message?.channel?.sendMessage({
              content,
              replies: [{ id: props.message.id, mention: true }],
            })
          }
          onTextReplacement={(emoji) =>
            props.message!.react(
              emoji.startsWith(":")
                ? emoji.slice(1, emoji.length - 1)
                : startsWithPackPUA(emoji)
                  ? emoji.slice(1)
                  : emoji,
            )
          }
        >
          {(triggerProps) => (
            <div
              ref={triggerProps.ref}
              class={tool()}
              onClick={triggerProps.onClickEmoji}
          use:floating={{ tooltip: { placement: "top", content: t`Add reaction` } }}
            >
                  <MdEmojiEmotions {...iconSize(20)} />
            </div>
          )}
        </CompositionMediaPicker>
      </Show>
      <Show when={props.message?.channel?.type === "TextChannel" && !isThread(props.message?.channel)}>
        <button type="button" class={tool()} aria-label={t`Create thread`}
          style={{ background: "transparent", border: "none", padding: "0" }}
          onClick={() => window.dispatchEvent(new CustomEvent(NEW_THREAD_EVENT, {
            detail: { channelId: props.message!.channelId, link: location.origin + props.message!.path },
          }))}
          use:floating={{ tooltip: { placement: "top", content: t`Create thread` } }}
        >
          <MdForum {...iconSize(19)} />
        </button>
      </Show>
      <Show when={props.message?.author?.self}>
        <div
          class={tool()}
          onClick={() => state.draft.setEditingMessage(props.message)}
          use:floating={{ tooltip: { placement: "top", content: t`Edit` } }}
        >
          <MdEdit {...iconSize(20)} />
        </div>
      </Show>
      <Show
        when={
          props.message?.author?.self ||
          props.message?.channel?.havePermission("ManageMessages")
        }
      >
        <div class={tool({ danger: true })} onClick={deleteMessage}
          use:floating={{ tooltip: { placement: "top", content: t`Delete` } }}>
          <MdDelete {...iconSize(20)} />
        </div>
      </Show>
      <div
        class={tool()}
        onClick={keepOpen}
        use:floating={{
          tooltip: { placement: "top", content: t`More` },
          contextMenu: () => <MessageContextMenu message={props.message!} />,
          contextMenuHandler: "click",
        }}
      >
        <MdMoreVert {...iconSize(20)} />
      </div>
    </Base>
  );
}

const Base = styled("div", {
  base: {
    top: "-20px",
    right: "16px",
    position: "absolute",
    zIndex: 2,

    alignItems: "center",
    gap: "2px",
    padding: "3px",

    display: "none",
    "&[data-open]": { display: "flex" },
    borderRadius: "9px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px var(--gangio-divider), 0 4px 12px #0002",
    fill: "var(--md-sys-color-on-surface-variant)",
    animation: "gangioPopIn 0.12s ease-out",
  },
});

const tool = cva({
  base: {
    cursor: "pointer",
    display: "grid",
    placeItems: "center",
    width: "32px",
    height: "32px",
    borderRadius: "6px",
    transition: "background 0.12s, fill 0.12s",
    _hover: {
      fill: "var(--md-sys-color-on-surface)",
      background: "var(--gangio-row-selected)",
    },
  },
  variants: {
    danger: {
      true: {
        _hover: { fill: "#e5484d", background: "color-mix(in srgb, #e5484d 14%, transparent)" },
      },
    },
  },
});
