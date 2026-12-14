import { For, Show, createMemo, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { User } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import { Avatar, Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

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
    <Dialog
      show={props.show}
      onClose={props.onClose}
      title={title()}
      actions={[{ text: <Trans>Done</Trans> }]}
    >
      <Body>
        <Show when={props.channel.server}>
          <p class="where">
            <Symbol size={16}>tag</Symbol>
            <span>{props.channel.name}</span>
          </p>
        </Show>

        <Search>
          <Symbol size={18}>search</Symbol>
          <input
            placeholder={t`Search for friends`}
            value={filter()}
            onInput={(e) => setFilter(e.currentTarget.value)}
          />
        </Search>

        <Friends>
          <For
            each={friends()}
            fallback={
              <p class="empty">
                <Show
                  when={filter()}
                  fallback={<Trans>Add some friends and they'll show up here.</Trans>}
                >
                  <Trans>No friends match that name.</Trans>
                </Show>
              </p>
            }
          >
            {(friend) => (
              <div class="row">
                <Avatar size={36} src={friend.avatarURL} fallback={friend.username} />
                <div class="names">
                  <span class="display">{friend.displayName}</span>
                  <span class="user">{friend.username}</span>
                </div>
                <button
                  type="button"
                  data-sent={sent().has(friend.id) ? "" : undefined}
                  disabled={sending().has(friend.id)}
                  onClick={() => send(friend)}
                >
                  <Show
                    when={sent().has(friend.id)}
                    fallback={<Trans>Invite</Trans>}
                  >
                    <Symbol size={16}>check</Symbol>
                    <Trans>Sent</Trans>
                  </Show>
                </button>
              </div>
            )}
          </For>
        </Friends>

        <LinkBox>
          <span class="label">
            <Trans>Or send a server invite link to a friend</Trans>
          </span>
          <div class="field">
            <input
              readOnly
              value={loading() ? t`Creating link…` : link()}
              onFocus={(e) => e.currentTarget.select()}
            />
            <button
              type="button"
              data-copied={copied() ? "" : undefined}
              disabled={loading()}
              onClick={copy}
            >
              <Show when={copied()} fallback={<Trans>Copy</Trans>}>
                <Trans>Copied</Trans>
              </Show>
            </button>
          </div>
          <span class="hint">
            <Trans>Anyone with this link can join. You can revoke it in Server settings, Invites.</Trans>
          </span>
        </LinkBox>
      </Body>
    </Dialog>
  );
}

const Body = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    width: "min(440px, 80vw)",
    "& .where": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      margin: "-4px 0 0",
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface-variant)",
    },
  },
});

const Search = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "40px",
    padding: "0 12px",
    borderRadius: "10px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow:
      "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    "&:focus-within": {
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)",
    },
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      font: "inherit",
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
    },
  },
});

const Friends = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    maxHeight: "260px",
    overflowY: "auto",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow:
      "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 5%, transparent)",
    "& .row": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "10px 14px",
    },
    "& .row + .row": {
      borderTop:
        "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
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
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background:
        "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      transition: "background 120ms",
      _hover: {
        background:
          "color-mix(in srgb, var(--md-sys-color-on-surface) 14%, transparent)",
      },
    },
    "& .row button:disabled": { opacity: 0.6, cursor: "default" },
    "& .row button[data-sent]": {
      color: "#10b981",
      background: "color-mix(in srgb, #10b981 14%, transparent)",
      cursor: "default",
    },
    "& .empty": {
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
    gap: "6px",
    marginTop: "4px",
    "& .label": {
      fontSize: "12px",
      fontWeight: 800,
      letterSpacing: "0.02em",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .field": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      padding: "4px 4px 4px 12px",
      borderRadius: "10px",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow:
        "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    },
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      font: "inherit",
      fontSize: "14px",
      fontFamily: "var(--fonts-monospace)",
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
    },
    "& .field button": {
      height: "34px",
      padding: "0 16px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13.5px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      transition: "background 150ms, color 150ms",
      _hover: { filter: "brightness(1.08)" },
    },
    "& .field button:disabled": { opacity: 0.6, cursor: "default" },
    "& .field button[data-copied]": {
      color: "#fff",
      background: "#10b981",
    },
    "& .hint": {
      fontSize: "12px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
  },
});
