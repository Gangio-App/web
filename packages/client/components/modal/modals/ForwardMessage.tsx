import { For, Show, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Channel } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { createForward } from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { Avatar, Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Modals } from "../types";

const MAX_TARGETS = 5;

/**
 * Forward a message to other conversations
 */
export function ForwardMessageModal(
  props: DialogProps & Modals & { type: "forward_message" },
) {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();

  const [query, setQuery] = createSignal("");
  const [picked, setPicked] = createSignal<string[]>([]);
  const [comment, setComment] = createSignal("");
  const [error, setError] = createSignal<string>();
  const [sending, setSending] = createSignal(false);

  /** Title shown for a conversation */
  const label = (c: Channel) =>
    c.type === "SavedMessages"
      ? t`Saved Notes`
      : c.type === "DirectMessage"
        ? (c.recipient?.displayName ?? c.recipient?.username ?? "")
        : (c.name ?? "");

  /** Everywhere the user can post, most recently active first */
  const targets = createMemo(() =>
    client()
      .channels.toList()
      .filter((c) => {
        if (props.crosspost) return c.type === "TextChannel" && !!c.server &&
          c.serverId === props.message.server?.id && c.id !== props.message.channelId &&
          c.havePermission("ViewChannel","SendMessage");
        if (c.type === "DirectMessage" && !c.active) return false;
        if (c.type === "TextChannel" && !c.server) return false;
        return c.havePermission("SendMessage");
      })
      .sort((a, b) => (b.lastMessageId ?? b.id).localeCompare(a.lastMessageId ?? a.id)),
  );

  const shown = () => {
    const q = query().trim().toLowerCase();
    const list = q
      ? targets().filter((c) =>
          `${label(c)} ${c.server?.name ?? ""}`.toLowerCase().includes(q),
        )
      : targets();
    return list.slice(0, 60);
  };

  const toggle = (id: string) =>
    setPicked((list) =>
      list.includes(id)
        ? list.filter((x) => x !== id)
        : list.length < MAX_TARGETS
          ? [...list, id]
          : list,
    );

  async function send() {
    setSending(true);
    setError();
    try {
      const { id } = await createForward(
        state.auth.getSession()?.token,
        props.message.channelId,
        props.message.id,
      );
      const note = comment().trim();
      for (const channelId of picked()) {
        const channel = client().channels.get(channelId);
        if (!channel || !channel.havePermission("SendMessage")) continue;
        if (props.crosspost && (channel.type !== "TextChannel" || !props.message.server ||
            channel.serverId !== props.message.server.id || !channel.havePermission("ViewChannel"))) continue;
        await channel.sendMessage({ content: `gangio:fwd/${id}` });
        if (note) await channel.sendMessage({ content: note });
      }
    } catch (e) {
      setError((e as Error).message);
      throw e;
    } finally {
      setSending(false);
    }
  }

  const sendText = () => {
    const count = picked().length;
    return count > 1 ? t`Send to ${count}` : t`Send`;
  };

  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      title={props.crosspost ? t`Crosspost to channels` : t`Forward message`}
      minWidth={460}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: sendText(),
          onClick: send,
          isDisabled: !picked().length || sending(),
        },
      ]}
    >
      <Wrap>
        <Search>
          <Symbol size={18}>search</Symbol>
          <input
            value={query()}
            placeholder={t`Search conversations`}
            onInput={(e) => setQuery(e.currentTarget.value)}
          />
        </Search>

        <List>
          <For
            each={shown()}
            fallback={
              <Empty>
                <Trans>Nothing found</Trans>
              </Empty>
            }
          >
            {(c) => (
              <Row
                data-active={picked().includes(c.id) ? "" : undefined}
                data-locked={
                  !picked().includes(c.id) && picked().length >= MAX_TARGETS ? "" : undefined
                }
                onClick={() => toggle(c.id)}
              >
                <Show
                  when={c.type === "TextChannel"}
                  fallback={
                    <Avatar
                      size={32}
                      src={c.type === "SavedMessages" ? c.user?.animatedAvatarURL : c.animatedIconURL}
                      fallback={label(c)}
                    />
                  }
                >
                  <Avatar size={32} shape="rounded-square" src={c.server?.animatedIconURL} fallback={c.server?.name} />
                </Show>
                <span class="text">
                  <span class="name">
                    <Show when={c.type === "TextChannel"}>#</Show>
                    {label(c)}
                  </span>
                  <Show when={c.server}>
                    <span class="sub">{c.server!.name}</span>
                  </Show>
                </span>
                <span class="check">
                  <Show when={picked().includes(c.id)}>
                    <Symbol size={16}>check</Symbol>
                  </Show>
                </span>
              </Row>
            )}
          </For>
        </List>

        <Comment
          maxLength={2000}
          value={comment()}
          placeholder={t`Add a message (optional)`}
          onInput={(e) => setComment(e.currentTarget.value)}
        />

        <Show when={error()}>
          <ErrorText>{error()}</ErrorText>
        </Show>
      </Wrap>
    </Dialog>
  );
}

const Wrap = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "12px", color: "var(--md-sys-color-on-surface)" },
});

const fieldBase = {
  border: "none",
  outline: "none",
  color: "inherit",
  font: "inherit",
  fontSize: "14px",
  borderRadius: "12px",
  background: "var(--md-sys-color-surface-container-high)",
  boxShadow: "inset 0 0 0 1.5px transparent",
  transition: "box-shadow 0.15s",
} as const;

const Search = styled("label", {
  base: {
    ...fieldBase,
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "0 12px",
    color: "var(--md-sys-color-outline)",
    _focusWithin: { boxShadow: "inset 0 0 0 1.5px #7c5cff" },
    "& input": {
      flex: 1,
      minWidth: 0,
      padding: "10px 0",
      border: "none",
      outline: "none",
      background: "transparent",
      font: "inherit",
      color: "var(--md-sys-color-on-surface)",
    },
  },
});

const List = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    height: "300px",
    overflowY: "auto",
    marginInline: "-4px",
    paddingInline: "4px",
  },
});

const Row = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    width: "100%",
    padding: "6px 10px 6px 6px",
    borderRadius: "12px",
    border: "none",
    cursor: "pointer",
    textAlign: "start",
    font: "inherit",
    color: "inherit",
    background: "transparent",
    flexShrink: 0,
    _hover: { background: "var(--md-sys-color-surface-container-high)" },
    "& .text": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column" },
    "& .name": { fontSize: "14px", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .sub": { fontSize: "12px", color: "var(--md-sys-color-outline)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .check": {
      display: "grid",
      placeItems: "center",
      flexShrink: 0,
      width: "20px",
      height: "20px",
      borderRadius: "50%",
      color: "#fff",
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-outline-variant)",
      transition: "background 0.15s, box-shadow 0.15s",
    },
    "&[data-active] .check": { background: "#7c5cff", boxShadow: "none" },
    "&[data-active]": { background: "rgba(124, 92, 255, 0.12)" },
    "&[data-locked]": { opacity: 0.45, cursor: "default" },
  },
});

const Comment = styled("input", {
  base: {
    ...fieldBase,
    padding: "11px 14px",
    _focus: { boxShadow: "inset 0 0 0 1.5px #7c5cff" },
  },
});

const Empty = styled("div", {
  base: { padding: "32px", textAlign: "center", fontSize: "14px", color: "var(--md-sys-color-outline)" },
});

const ErrorText = styled("div", {
  base: { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-error)" },
});
