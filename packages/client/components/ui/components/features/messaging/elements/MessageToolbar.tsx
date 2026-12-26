import { For, Show, createSignal, onCleanup } from "solid-js";

import { Message } from "stoat.js";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { MessageContextMenu } from "@revolt/app";
import { useUser } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { useLingui } from "@lingui-solid/solid/macro";
import { iconSize } from "@revolt/ui/components/utils";

import { useMessagePrompt, usePinAction } from "@revolt/app/menus/MessageActions";
import MdBookmark from "@material-design-icons/svg/outlined/bookmark_border.svg?component-solid";
import MdContentCopy from "@material-design-icons/svg/outlined/content_copy.svg?component-solid";
import MdLink from "@material-design-icons/svg/outlined/link.svg?component-solid";
import MdMarkChatUnread from "@material-design-icons/svg/outlined/mark_chat_unread.svg?component-solid";
import MdPin from "@material-design-icons/svg/outlined/pin_invoke.svg?component-solid";
import MdShortcut from "@material-design-icons/svg/outlined/shortcut.svg?component-solid";
import MdDelete from "@material-design-icons/svg/outlined/delete.svg?component-solid";
import MdEdit from "@material-design-icons/svg/outlined/edit.svg?component-solid";
import MdEmojiEmotions from "@material-design-icons/svg/outlined/emoji_emotions.svg?component-solid";
import MdMoreVert from "@material-design-icons/svg/outlined/more_horiz.svg?component-solid";
import MdReply from "@material-design-icons/svg/outlined/reply.svg?component-solid";

import { UnicodeEmoji } from "@revolt/markdown/emoji";
import { startsWithPackPUA } from "@revolt/markdown/emoji/UnicodeEmoji";
import { CompositionMediaPicker } from "../composition";

const [shift, setShift] = createSignal(false);
const syncShift = (e: KeyboardEvent | MouseEvent) => setShift(e.shiftKey);
const clearShift = () => setShift(false);
let mounted = 0;

export function MessageToolbar(props: { message?: Message }) {
  const user = useUser();
  const { t } = useLingui();
  const state = useState();
  const { openModal, showError } = useModals();
  const changePin = usePinAction();
  const messagePrompt = useMessagePrompt();
  if (++mounted === 1) {
    window.addEventListener("keydown", syncShift, true);
    window.addEventListener("keyup", syncShift, true);
    window.addEventListener("blur", clearShift);
  }
  onCleanup(() => {
    if (--mounted) return;
    window.removeEventListener("keydown", syncShift, true);
    window.removeEventListener("keyup", syncShift, true);
    window.removeEventListener("blur", clearShift);
    clearShift();
  });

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
  function deleteMessage() {
    if (props.message) {
      openModal({
        type: "delete_message",
        message: props.message,
      });
    }
  }

  return (
    <Base onMouseEnter={syncShift} class="Toolbar" data-open={menuOpen() ? "" : undefined}>
      <Show when={shift()} fallback={
        <Show when={props.message?.channel?.havePermission("React")}>
          <For each={["❤️", "👍", "✅"]}>{emoji => {
            const active = () => !!props.message!.reactions.get(emoji)?.has(user()!.id);
            return <button type="button" class={tool()} aria-label={emoji} use:floating={{ tooltip: { placement: "top", content: t`Add reaction` } }} aria-pressed={active()}
              style={{ "font-size": "19px" }}
              onClick={() => (active() ? props.message!.unreact(emoji) : props.message!.react(emoji)).catch(showError)}><UnicodeEmoji emoji={emoji} /></button>;
          }}</For>
          <span style={{ width:"1px", height:"20px", background:"var(--gangio-divider)", margin:"auto 3px" }} />
        </Show>
      }>
        <button type="button" class={tool()} aria-label={t`Copy link`} use:floating={{ tooltip: { placement: "top", content: t`Copy link` } }} onClick={() => navigator.clipboard.writeText(location.origin + props.message!.path).catch(showError)}><MdLink {...iconSize(20)} /></button>
        <Show when={props.message?.content}>
          <button type="button" class={tool()} aria-label={t`Copy text`} use:floating={{ tooltip: { placement: "top", content: t`Copy text` } }} onClick={() => navigator.clipboard.writeText(props.message!.content!).catch(showError)}><MdContentCopy {...iconSize(20)} /></button>
        </Show>
        <button type="button" class={tool()} aria-label={t`Bookmark message`} use:floating={{ tooltip: { placement: "top", content: t`Bookmark message` } }} onClick={() => {
          const message = props.message!;
            messagePrompt(message, "bookmark", () => {
              const label = [message.author?.username, message.channel?.name].filter(Boolean).join(" · ").replace(/[^\p{L}\p{N} ._-]/gu, "").slice(0, 100);
              void user()!.openDM().then(notes => notes.sendMessage("Bookmark · " + label + "\n" + (location.origin + message.path))).catch(showError);
            });

        }}><MdBookmark {...iconSize(20)} /></button>
        <Show when={props.message?.channel?.type === "DirectMessage" || props.message?.channel?.havePermission("ManageMessages")}>
          <button type="button" class={tool()} aria-label={props.message?.pinned ? t`Unpin message` : t`Pin message`} use:floating={{ tooltip: { placement: "top", content: props.message?.pinned ? t`Unpin message` : t`Pin message` } }} onClick={() => changePin(props.message!, !props.message!.pinned, false, showError)}><MdPin {...iconSize(20)} /></button>
        </Show>
        <button type="button" class={tool()} aria-label={t`Mark as unread`} use:floating={{ tooltip: { placement: "top", content: t`Mark as unread` } }} onClick={() => props.message!.ack(true, false, true)}><MdMarkChatUnread {...iconSize(20)} /></button>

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

      <Show when={props.message?.author?.self}>
        <div
          class={tool()}
          onClick={() => state.draft.setEditingMessage(props.message)}
          use:floating={{ tooltip: { placement: "top", content: t`Edit` } }}
        >
          <MdEdit {...iconSize(20)} />
        </div>
      </Show>
      <Show when={shift()} fallback={
        <Show when={props.message?.channel?.havePermission("SendMessage")}>
        <button type="button" aria-label={t`Reply`}
          class={tool()}
          onClick={() => state.draft.addReply(props.message!, user()!.id)}
          use:floating={{ tooltip: { placement: "top", content: t`Reply` } }}
        >
          <MdReply {...iconSize(20)} />
        </button>
      </Show>
      }>
        <button type="button" class={tool()} aria-label={t`Forward`} use:floating={{ tooltip: { placement: "top", content: t`Forward` } }} onClick={() => openModal({ type: "forward_message", message: props.message! })}><MdShortcut {...iconSize(20)} /></button>
      </Show>
      <Show when={shift()}>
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
      </Show>
      <Show when={!shift() || menuOpen()}>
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
      </Show>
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
    background: "transparent", border: "none", padding: "0", fill: "inherit",
    "& img.emoji": { width: "19px", height: "19px", pointerEvents: "none" },
    "&[aria-pressed=true]": { background: "var(--gangio-row-selected)" },
    cursor: "pointer",
    display: "grid",
    placeItems: "center",
    width: "min(32px, 8.3vw)",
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
