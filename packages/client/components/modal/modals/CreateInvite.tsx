import { For, Match, Show, Switch, createMemo, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { User } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import { Avatar, Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

import { Sheet, SheetHead } from "./Sheet";

/**
 * Invite people to a server: send to friends, or copy the link
 */
export function CreateInviteModal(
  props: DialogProps & Modals & { type: "create_invite" },
) {
  const { t } = useLingui();
  const client = useClient();
  const { showError } = useModals();

  const [link, setLink] = createSignal("");
  const [loading, setLoading] = createSignal(true);
  const [copied, setCopied] = createSignal(false);
  const [filter, setFilter] = createSignal("");
  const [sending, setSending] = createSignal<Set<string>>(new Set());
  const [sent, setSent] = createSignal<Set<string>>(new Set());

  const urlFor = (code: string) =>
    CONFIGURATION.IS_STOAT
      ? `https://gangio.pro/invite/${code}`
      : `${window.location.protocol}//${window.location.host}/invite/${code}`;

  let pending: Promise<string> | undefined;
  function ensureLink() {
    if (link()) return Promise.resolve(link());
    pending ??= props.channel.createInvite().then(({ _id }) => {
      const url = urlFor(_id);
      setLink(url);
      return url;
    });
    return pending;
  }

  onMount(() =>
    ensureLink()
      .catch(showError)
      .finally(() => setLoading(false)),
  );

  const title = () => {
    const name = props.channel.server?.name ?? props.channel.name;
    return t`Invite friends to ${name}`;
  };

  const friends = createMemo(() => {
    const query = filter().trim().toLowerCase();
    return client()
      .users.toList()
      .filter((user) => user.relationship === "Friend")
      .filter(
        (user) =>
          !query ||
          user.displayName.toLowerCase().includes(query) ||
          user.username.toLowerCase().includes(query),
      )
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  });

  async function copy() {
    const url = await ensureLink().catch(showError);
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  async function send(friend: User) {
    if (sending().has(friend.id) || sent().has(friend.id)) return;
    setSending((s) => new Set(s).add(friend.id));
    try {
      const url = await ensureLink();
      // open the DM without switching to it locally
      const dm = (await client().api.get(`/users/${friend.id}/dm`)) as {
        _id: string;
      };
      await client().api.post(`/channels/${dm._id}/messages`, {
        content: url,
      });
      setSent((s) => new Set(s).add(friend.id));
    } catch (e) {
      showError(e);
    } finally {
      setSending((s) => {
        const next = new Set(s);
        next.delete(friend.id);
        return next;
      });
    }
  }

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0} minWidth={460}>
      <Sheet>
        <SheetHead
          art={
            <Show when={props.channel.server} fallback={<Symbol size={24}>group_add</Symbol>}>
              <Avatar
                size={48}
                shape="rounded-square"
                src={props.channel.server!.animatedIconURL}
                fallback={props.channel.server!.name}
              />
            </Show>
          }
          title={title()}
          sub={
            <Show when={props.channel.server}>
              <span class="where">
                <Symbol size={15}>tag</Symbol>
                {props.channel.name}
              </span>
            </Show>
          }
          onClose={props.onClose}
        />

        <label class="field">
          <Symbol size={20}>search</Symbol>
          <input
            placeholder={t`Search for friends`}
            value={filter()}
            onInput={(e) => setFilter(e.currentTarget.value)}
          />
        </label>

        <Friends>
          <For
            each={friends()}
            fallback={
              <p class="empty">
                <Symbol size={32}>{filter() ? "person_search" : "group"}</Symbol>
                <Show when={filter()} fallback={<Trans>Add some friends and they'll show up here.</Trans>}>
                  <Trans>No friends match that name.</Trans>
                </Show>
              </p>
            }
          >
            {(friend, i) => (
              <div class="row" style={{ "animation-delay": `${Math.min(i(), 10) * 30}ms` }}>
                <Avatar size={38} src={friend.animatedAvatarURL} fallback={friend.username} />
                <div class="names">
                  <span class="display">{friend.displayName}</span>
                  <span class="user">@{friend.username}</span>
                </div>
                <button
                  type="button"
                  data-sent={sent().has(friend.id) ? "" : undefined}
                  disabled={sending().has(friend.id)}
                  onClick={() => send(friend)}
                >
                  <Switch
                    fallback={
                      <>
                        <Symbol size={16}>send</Symbol>
                        <Trans>Invite</Trans>
                      </>
                    }
                  >
                    <Match when={sending().has(friend.id)}>
                      <i class="spin" />
                    </Match>
                    <Match when={sent().has(friend.id)}>
                      <span class="tick">
                        <Symbol size={16}>check</Symbol>
                      </span>
                      <Trans>Sent</Trans>
                    </Match>
                  </Switch>
                </button>
              </div>
            )}
          </For>
        </Friends>

        <LinkBox>
          <span class="label">
            <Trans>Or send a server invite link to a friend</Trans>
          </span>
          <div class="link" data-copied={copied() ? "" : undefined}>
            <Symbol size={18}>link</Symbol>
            <input readOnly value={loading() ? t`Creating link…` : link()} onFocus={(e) => e.currentTarget.select()} />
            <button type="button" class="primary" disabled={loading()} onClick={copy}>
              <Show
                when={copied()}
                fallback={
                  <>
                    <Symbol size={16}>content_copy</Symbol>
                    <Trans>Copy</Trans>
                  </>
                }
              >
                <Symbol size={16}>check</Symbol>
                <Trans>Copied</Trans>
              </Show>
            </button>
          </div>
          <span class="hint">
            <Symbol size={14}>info</Symbol>
            <Trans>Anyone with this link can join. You can revoke it in Server settings, Invites.</Trans>
          </span>
        </LinkBox>

        <div class="foot">
          <button type="button" class="ghost" onClick={props.onClose}>
            <Trans>Done</Trans>
          </button>
        </div>
      </Sheet>
    </Dialog>
  );
}

const Friends = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    maxHeight: "264px",
    overflowY: "auto",
    padding: "4px",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container-low)",
    scrollbarWidth: "thin",
    boxShadow:
      "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 5%, transparent)",
    "& .row": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "8px 10px",
      borderRadius: "13px",
      transition: "background 0.15s",
      animation: "gangioRise 0.35s cubic-bezier(.2,.8,.2,1) backwards",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)" },
    },
    "& .names": {
      display: "flex",
      flexDirection: "column",
      flex: 1,
      minWidth: 0,
    },
    "& .display": {
      fontSize: "14px",
      fontWeight: 700,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& .user": {
      fontSize: "12.5px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .row button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      height: "32px",
      padding: "0 14px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 800,
      minWidth: "86px",
      justifyContent: "center",
      color: "var(--md-sys-color-on-surface)",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      transition: "background 0.15s, color 0.15s, transform 0.15s cubic-bezier(.34,1.56,.64,1)",
      _hover: {
        color: "var(--md-sys-color-on-primary)",
        background: "var(--md-sys-color-primary)",
        transform: "translateY(-1px)",
      },
      "&:active": { transform: "scale(0.95)" },
    },
    "& .row button .spin": {
      width: "14px",
      height: "14px",
      borderRadius: "50%",
      border: "2px solid currentColor",
      borderTopColor: "transparent",
      animation: "spin 0.7s linear infinite",
    },
    "& .tick": { display: "inline-flex", animation: "gangioBadgePop 0.45s cubic-bezier(.2,.9,.3,1.3)" },
    "& .row button:disabled": { opacity: 0.6, cursor: "default" },
    "& .row button[data-sent]": {
      color: "#10b981",
      background: "color-mix(in srgb, #10b981 14%, transparent)",
      cursor: "default",
      transform: "none",
    },
    "& .empty": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "8px",
      margin: 0,
      padding: "28px 16px",
      textAlign: "center",
      fontSize: "13.5px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
  },
});

const LinkBox = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& .label": { margin: 0 },
    "& .link": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "4px 4px 4px 14px",
      borderRadius: "13px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
      transition: "box-shadow 0.2s",
    },
    "& .link[data-copied]": { boxShadow: "inset 0 0 0 1.5px #10b981" },
    "& .link input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      font: "inherit",
      fontSize: "13.5px",
      fontFamily: "var(--fonts-monospace)",
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
    },
    "& .link .primary": { height: "38px", minWidth: "104px", padding: "0 14px" },
    "& .link[data-copied] .primary": { color: "#fff", background: "#10b981", boxShadow: "none" },
    "& .hint": {
      display: "flex",
      alignItems: "flex-start",
      gap: "6px",
      fontSize: "12px",
      lineHeight: 1.45,
      color: "var(--md-sys-color-on-surface-variant)",
      "& > :first-child": { marginTop: "1px", flexShrink: 0 },
    },
  },
});
