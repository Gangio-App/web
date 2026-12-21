import { NEW_THREAD_EVENT, isThread } from "@revolt/common/lib/threads";
import { useMessagePrompt } from "./MessageActions";
import MdForum from "@material-design-icons/svg/outlined/forum.svg?component-solid";
import MdBookmark from "@material-design-icons/svg/outlined/bookmark_border.svg?component-solid";
import MdSpeak from "@material-design-icons/svg/outlined/volume_up.svg?component-solid";
import MdTranslate from "@material-design-icons/svg/outlined/translate.svg?component-solid";
import { For, Match, Show, Switch } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { File, Message } from "stoat.js";

import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { useClient, useUser } from "@revolt/client";
import { SUPER_COST, superReact } from "@revolt/common/lib/gangio";
import { CustomEmoji, UnicodeEmoji } from "@revolt/markdown/emoji";
import { useModals } from "@revolt/modal";
import { setSpotlight } from "@revolt/common/lib/spotlight";
import { useState } from "@revolt/state";

import MdBadge from "@material-design-icons/svg/outlined/badge.svg?component-solid";
import MdContentCopy from "@material-design-icons/svg/outlined/content_copy.svg?component-solid";
import MdDelete from "@material-design-icons/svg/outlined/delete.svg?component-solid";
import MdDeleteSweep from "@material-design-icons/svg/outlined/delete_sweep.svg?component-solid";
import MdDownload from "@material-design-icons/svg/outlined/download.svg?component-solid";
import MdEdit from "@material-design-icons/svg/outlined/edit.svg?component-solid";
import MdLink from "@material-design-icons/svg/outlined/link.svg?component-solid";
import MdMarkChatUnread from "@material-design-icons/svg/outlined/mark_chat_unread.svg?component-solid";
import MdOpenInNew from "@material-design-icons/svg/outlined/open_in_new.svg?component-solid";
import MdPin from "@material-design-icons/svg/outlined/pin_invoke.svg?component-solid";
import MdReply from "@material-design-icons/svg/outlined/reply.svg?component-solid";
import MdReport from "@material-design-icons/svg/outlined/report.svg?component-solid";
import MdShare from "@material-design-icons/svg/outlined/share.svg?component-solid";
import MdShortcut from "@material-design-icons/svg/outlined/shortcut.svg?component-solid";
import MdShield from "@material-design-icons/svg/outlined/shield.svg?component-solid";

import MdSentimentContent from "@material-symbols/svg-400/outlined/sentiment_content.svg?component-solid";
import MdAutoAwesome from "@material-design-icons/svg/outlined/auto_awesome.svg?component-solid";

/** One-click reactions across the top of the menu */
const QUICK_REACTIONS = ["👍", "❤️", "😂", "🔥"];

/** Emojis offered for super reactions, after the ones already on the message */
const SUPER_EMOJIS = ["🔥", "❤️", "😂", "🎉", "👑", "💯", "😮", "🙏"];

import {
  ContextMenu,
  ContextMenuButton,
  ContextMenuDivider,
  ContextMenuSubMenu,
} from "./ContextMenu";

/**
 * Context menu for messages
 */
export function MessageContextMenu(props: { message?: Message; file?: File; onReply?: () => void; onEdit?: () => void; postUrl?: string }) {
  const user = useUser();
  const state = useState();
  const client = useClient();
  const { openModal, showError } = useModals();
  const { t } = useLingui();
  const messagePrompt = useMessagePrompt();

  /**
   * Reply to this message
   */
  const selected = window.getSelection()?.toString().trim().slice(0, 1000);
  const readable = () => props.message?.channel?.havePermission("ViewChannel", "ReadMessageHistory") && !props.message?.systemMessage;
  function reply() {
    if (props.onReply) return props.onReply();
    state.draft.addReply(props.message!, user()!.id);
  }

  /**
   * Forward this message to other conversations
   */
  function forward() {
    openModal({ type: "forward_message", message: props.message! });
  }

  /** Emojis to offer for a super reaction */
  const superEmojis = () =>
    [...new Set([...props.message!.reactions.keys(), ...SUPER_EMOJIS])].slice(0, 12);

  /**
   * Super react: costs coins and plays a burst for everyone in the channel
   */
  async function superReactWith(emoji: string) {
    const message = props.message!;
    try {
      await superReact(state.auth.getSession()?.token, message.channelId, message.id, emoji);
      if (!message.reactions.get(emoji)?.has(user()!.id)) {
        await message.react(emoji).catch(() => {});
      }
    } catch (e) {
      showError(e);
    }
  }

  const superLabel = () => {
    const cost = SUPER_COST;
    return t`${cost} Gang Coins each`;
  };

  /**
   * Mark message as unread
   */
  function markAsUnread() {
    props.message!.ack(true, false, true);
  }

  /**
   * Copy message contents to clipboard
   */
  function copyText() {
    navigator.clipboard.writeText(props.message!.content);
  }

  /**
   * Report the message
   */
  function report() {
    openModal({
      type: "report_content",
      target: props.message!,
      client: client(),
    });
  }

  /**
   * Delete the message
   */
  function deleteMessage(ev: MouseEvent) {
    if (ev.shiftKey) {
      props.message!.delete();
    } else {
      openModal({
        type: "delete_message",
        message: props.message!,
      });
    }
  }

  /**
   * Open message in Stoat Admin Panel
   */
  function openAdminPanel() {
    window.open(
      `https://old-admin.stoatinternal.com/panel/inspect/message/${props.message!.id}`,
      "_blank",
    );
  }

  /**
   * Copy message link to clipboard
   */
  function copyLink() {
    if (props.postUrl) return void navigator.clipboard.writeText(props.postUrl);
    navigator.clipboard.writeText(
      `${location.origin}${
        props.message!.server ? `/server/${props.message!.server?.id}` : ""
      }/channel/${props.message!.channelId}/${props.message!.id}`,
    );
  }

  /**
   * Copy message id to clipboard
   */
  function copyId() {
    navigator.clipboard.writeText(props.message!.id);
  }

  /**
   * Opens the file preview in a new tab
   */
  function OpenFile() {
    window.open(props.file?.originalUrl, "_blank");
  }

  /**
   * Copies the link to the original url of the file
   */
  function CopyLink() {
    navigator.clipboard.writeText(props.file?.originalUrl ?? "");
  }

  return (
    <ContextMenu>
      <Show when={props.file && (!props.message || readable())}>
        <ContextMenuButton icon={MdContentCopy} onClick={() => navigator.clipboard.writeText(props.file!.id)}>
          <Trans>Copy attachment ID</Trans>
        </ContextMenuButton>
        <ContextMenuButton icon={MdOpenInNew} onClick={OpenFile}>
          <Trans>Open file</Trans>
        </ContextMenuButton>
        <ContextMenuButton icon={MdLink} onClick={CopyLink}>
          <Trans>Copy link</Trans>
        </ContextMenuButton>
        <a
          target="_blank"
          download={props.file?.filename}
          href={props.file?.originalUrl}
        >
          <ContextMenuButton icon={MdDownload}>
            <Trans>Save file</Trans>
          </ContextMenuButton>
        </a>

        <ContextMenuDivider />
      </Show>
      <Show when={props.message}>
        <Show when={props.message!.channel?.havePermission("React")}>
          <QuickReactions>
            <For each={QUICK_REACTIONS}>
              {(emoji) => (
                <button
                  type="button"
                  aria-label={emoji}
                  data-on={props.message!.reactions.get(emoji)?.has(user()!.id) ? "" : undefined}
                  onClick={() =>
                    props.message!.reactions.get(emoji)?.has(user()!.id)
                      ? props.message!.unreact(emoji)
                      : props.message!.react(emoji)
                  }
                >
                  <UnicodeEmoji emoji={emoji} />
                </button>
              )}
            </For>
          </QuickReactions>
        </Show>
        <Show when={props.message!.content}>
          <ContextMenuButton icon={MdTranslate} onClick={() => messagePrompt(props.message!, "translate", () => {})}>
            <Trans>Translate</Trans>
          </ContextMenuButton>
          <Show when={"speechSynthesis" in window}>
            <ContextMenuButton icon={MdSpeak} onClick={() => {
              const synth = window.speechSynthesis;
              if (synth.speaking) return synth.cancel();
              const utterance = new SpeechSynthesisUtterance(props.message!.content);
              const local = synth.getVoices().find(v => v.localService && v.lang.split("-")[0] === navigator.language.split("-")[0]);
              if (local) utterance.voice = local;
              synth.speak(utterance);
            }}>
              {window.speechSynthesis?.speaking ? t`Stop speaking` : t`Speak message`}
            </ContextMenuButton>
          </Show>
        </Show>
        <Show when={props.message!.channel?.type === "TextChannel" && !isThread(props.message!.channel)}>
          <ContextMenuButton icon={MdForum} onClick={() => {
            const message = props.message!;
            window.dispatchEvent(new CustomEvent(NEW_THREAD_EVENT, {
              detail: { channelId: message.channelId, link: location.origin + message.path },
            }));
          }}>
            <Trans>Create thread</Trans>
          </ContextMenuButton>
        </Show>
        <Show when={readable() && selected && props.message!.content?.includes(selected)}>
          <ContextMenuButton icon={MdOpenInNew} onClick={() => window.open("https://www.google.com/search?q=" + encodeURIComponent(selected!), "_blank", "noopener,noreferrer")}>
            <Trans>Search Google for selected text</Trans>
          </ContextMenuButton>
        </Show>
        <Show when={readable() && props.message!.channel?.type === "TextChannel" && props.message!.server &&
            props.message!.channel.havePermission("SendMessage") && props.message!.authorId === user()?.id && props.message!.embeds?.length}>
          <ContextMenuButton icon={MdLink} onClick={async () => {
            if (!confirm(t`Remove link previews for everyone?`)) return;
            try {
              const res = await fetch("/api/social/public/thread/suppress", {
                method: "POST", headers: {"Content-Type":"application/json"},
                body: JSON.stringify({ token: state.auth.getSession()?.token, channel: props.message!.channelId, message: props.message!.id })
              });
              if (!res.ok) throw new Error(t`Could not remove previews.`);
            } catch (e) { showError(e); }
          }}><Trans>Suppress embeds</Trans></ContextMenuButton>
        </Show>
        <Show when={readable() && props.message!.channel?.type === "TextChannel" && !isThread(props.message!.channel) &&
          props.message!.authorId === user()?.id && props.message!.server?.channels.some(c =>
            c.type === "TextChannel" && c.id !== props.message!.channelId && c.havePermission("ViewChannel","SendMessage"))}>
          <ContextMenuButton icon={MdShare} onClick={() => openModal({type:"forward_message", message:props.message!, crosspost:true})}>
            <Trans>Crosspost to channels</Trans>
          </ContextMenuButton>
        </Show>
        <Show when={readable() && props.message!.channel?.type !== "SavedMessages"}>
          <ContextMenuButton icon={MdBookmark} onClick={() => {
            const message = props.message!;
            messagePrompt(message, "bookmark", () => {
              const label = [message.author?.username, message.channel?.name].filter(Boolean).join(" · ").replace(/[^\p{L}\p{N} ._-]/gu, "").slice(0, 100);
              void user()!.openDM().then(notes => notes.sendMessage("Bookmark · " + label + "\n" + (props.postUrl?.startsWith(location.origin + "/server/") && !message.replyIds?.length ? props.postUrl : location.origin + message.path))).catch(showError);
            });
          }}><Trans>Bookmark message</Trans></ContextMenuButton>
        </Show>
        <Show when={props.message!.channel?.havePermission("SendMessage")}>
          <ContextMenuButton icon={MdReply} onClick={reply}>
            <Trans>Reply</Trans>
          </ContextMenuButton>
        </Show>
        <ContextMenuButton icon={MdShortcut} onClick={forward}>
          <Trans>Forward</Trans>
        </ContextMenuButton>
        <Show when={props.message!.channel?.havePermission("React")}>
          <ContextMenuSubMenu
            icon={MdAutoAwesome}
            buttonContent={<Trans>Super react</Trans>}
          >
            <SuperGrid>
              <span class="cost">
                <GangCoin size={14} /> {superLabel()}
              </span>
              <div class="emojis">
                <For each={superEmojis()}>
                  {(emoji) => (
                    <button onClick={() => superReactWith(emoji)}>
                      <Switch fallback={<UnicodeEmoji emoji={emoji} />}>
                        <Match when={emoji.length === 26}>
                          <CustomEmoji id={emoji} />
                        </Match>
                      </Switch>
                    </button>
                  )}
                </For>
              </div>
            </SuperGrid>
          </ContextMenuSubMenu>
        </Show>
        <ContextMenuButton icon={MdContentCopy} onClick={copyText}>
          <Trans>Copy text</Trans>
        </ContextMenuButton>
        <ContextMenuButton icon={MdMarkChatUnread} onClick={markAsUnread}>
          <Trans>Mark as unread</Trans>
        </ContextMenuButton>
        <Show when={props.message!.authorId && !props.message!.masquerade}>
          <ContextMenuButton
            icon={MdAutoAwesome}
            onClick={() =>
              setSpotlight({
                channelId: props.message!.channelId,
                userId: props.message!.authorId!,
                name:
                  props.message!.member?.nickname ??
                  props.message!.author?.displayName ??
                  props.message!.author?.username ??
                  "",
              })
            }
          >
            <Trans>Spotlight this person</Trans>
          </ContextMenuButton>
        </Show>
        <ContextMenuDivider />
        <Show
          when={
            props.message!.author?.self &&
            props.message!.channel?.havePermission("SendMessage")
          }
        >
          <ContextMenuButton
            icon={MdEdit}
            onClick={() => props.onEdit ? props.onEdit() : state.draft.setEditingMessage(props.message!)}
          >
            <Trans>Edit message</Trans>
          </ContextMenuButton>
        </Show>
        <Show
          when={
            props.message!.channel?.type === "DirectMessage" ||
            props.message!.channel?.havePermission("ManageMessages")
          }
        >
          <ContextMenuButton
            icon={MdPin}
            onClick={(event) => {
              const message = props.message!;
              if (message.pinned) return void message.unpin().catch(showError);
              const pin = () => void message.pin().catch(showError);
              if (event.shiftKey) pin();
              else messagePrompt(message, "pin", pin);
            }}
          >
            <Switch fallback={<Trans>Pin message</Trans>}>
              <Match when={props.message!.pinned}>
                <Trans>Unpin message</Trans>
              </Match>
            </Switch>
          </ContextMenuButton>
        </Show>
        <Show
          when={
            props.message!.reactions.size &&
            props.message!.channel?.havePermission("ManageMessages")
          }
        >
          <ContextMenuSubMenu
            icon={MdDeleteSweep}
            onClick={() => props.message!.clearReactions()}
            buttonContent={<Trans>Remove reaction</Trans>}
          >
            <For each={[...props.message!.reactions.keys()]}>
              {(key) => (
                <ContextMenuButton
                  onClick={() => props.message!.unreact(key, true)}
                >
                  <Switch fallback={<UnicodeEmoji emoji={key} />}>
                    <Match when={key.length === 26}>
                      <CustomEmoji id={key} />
                    </Match>
                  </Switch>
                </ContextMenuButton>
              )}
            </For>
          </ContextMenuSubMenu>
        </Show>
        <Show
          when={
            props.message!.reactions.size &&
            props.message!.channel?.havePermission("ManageMessages")
          }
        >
          <ContextMenuButton
            symbol={MdSentimentContent}
            onClick={() => props.message!.clearReactions()}
          >
            <Trans>Remove all reactions</Trans>
          </ContextMenuButton>
        </Show>
        <ContextMenuDivider />
        <Show
          when={
            props.message!.author?.self ||
            props.message!.channel?.havePermission("ManageMessages")
          }
        >
          <ContextMenuButton
            icon={MdDelete}
            onClick={deleteMessage}
            destructive
          >
            <Trans>Delete message</Trans>
          </ContextMenuButton>
        </Show>
        <Show when={!props.message!.author?.self}>
          <ContextMenuButton icon={MdReport} onClick={report} destructive>
            <Trans>Report message</Trans>
          </ContextMenuButton>
        </Show>
        <ContextMenuDivider />
        <Show when={state.settings.getValue("advanced:admin_panel")}>
          <ContextMenuButton icon={MdShield} onClick={openAdminPanel}>
            <Trans>Admin Panel</Trans>
          </ContextMenuButton>
        </Show>
        <ContextMenuButton icon={MdShare} onClick={copyLink}>
          <Trans>Copy link</Trans>
        </ContextMenuButton>
        <Show when={state.settings.getValue("advanced:copy_id")}>
          <ContextMenuButton icon={MdBadge} onClick={copyId}>
            <Trans>Copy message ID</Trans>
          </ContextMenuButton>
        </Show>
      </Show>
    </ContextMenu>
  );
}

const SuperGrid = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    padding: "6px",
    "& .cost": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      paddingInline: "4px",
      fontSize: "12px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .emojis": { display: "grid", gridTemplateColumns: "repeat(4, 36px)", gap: "4px" },
    "& .emojis button": {
      display: "grid",
      placeItems: "center",
      width: "36px",
      height: "36px",
      borderRadius: "10px",
      border: "none",
      cursor: "pointer",
      fontSize: "20px",
      background: "transparent",
      transition: "transform 0.12s, background 0.12s",
      _hover: {
        transform: "scale(1.15)",
        background: "color-mix(in srgb, #ffb400 18%, transparent)",
      },
    },
    "& .emojis img": { width: "22px", height: "22px", objectFit: "contain" },
  },
});

const QuickReactions = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(4, 1fr)",
    gap: "4px",
    padding: "2px 2px 6px",
    marginBottom: "2px",
    borderBottom: "1px solid var(--gangio-divider)",
    "& button": {
      display: "grid",
      placeItems: "center",
      height: "38px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      fontSize: "22px",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background var(--transitions-fast), transform var(--transitions-fast)",
      "& img": { width: "24px", height: "24px" },
      "&:hover": {
        background: "var(--md-sys-color-surface-container-highest)",
        transform: "translateY(-1px)",
      },
      "&[data-on]": {
        background: "color-mix(in srgb, var(--md-sys-color-primary) 22%, transparent)",
      },
    },
  },
});
