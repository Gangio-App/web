import { For, Show, createResource, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { frameFor } from "@revolt/common/lib/gangio";
import {
  MessageRequest,
  acceptRequest,
  ignoreRequest,
  ignoredRequests,
  messageRequests,
  messageRequestsEnabled,
  refreshMessageRequests,
  reportSpam,
  spamRequests,
} from "@revolt/common/lib/messageRequests";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { Avatar, Header, main } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { HeaderIcon } from "./common/CommonHeader";

/**
 * Message requests: DMs from people you're not friends with
 */
export function MessageRequests() {
  const { t } = useLingui();
  const { openModal } = useModals();
  const [tab, setTab] = createSignal<"requests" | "ignored" | "spam">("requests");

  onMount(() => refreshMessageRequests());

  const list = () =>
    tab() === "requests" ? messageRequests() : tab() === "spam" ? spamRequests() : ignoredRequests();

  return (
    <Base>
      <Header placement="primary">
        <HeaderIcon>
          <Symbol>mark_email_unread</Symbol>
        </HeaderIcon>
        <Trans>Message requests</Trans>
        <Tabs>
          <i class="sep" />
          <button type="button" data-on={tab() === "requests" ? "" : undefined} onClick={() => setTab("requests")}>
            <Trans>Requests</Trans>
            <Show when={messageRequests().length}>
              <b>{messageRequests().length}</b>
            </Show>
          </button>
          <button type="button" data-on={tab() === "ignored" ? "" : undefined} onClick={() => setTab("ignored")}>
            {(() => {
              const count = ignoredRequests().length;
              return count ? t`Ignored (${count})` : t`Ignored`;
            })()}
          </button>
          <button type="button" data-on={tab() === "spam" ? "" : undefined} onClick={() => setTab("spam")}>
            <Symbol size={16}>report</Symbol>
            {(() => {
              const count = spamRequests().length;
              return count ? t`Spam (${count})` : t`Spam`;
            })()}
          </button>
        </Tabs>
      </Header>

      <main class={main()}>
        <Scroll use:scrollable>
          <Show when={tab() === "spam"}>
            <Info>
              <Symbol size={22}>report</Symbol>
              <span>
                <Trans>
                  Messages that look like spam land here: brand new accounts, suspicious links, or people messaging lots
                  of strangers at once. You won't get notified about them.
                </Trans>
              </span>
            </Info>
          </Show>
          <Show
            when={tab() !== "spam" && messageRequestsEnabled()}
            fallback={
              <Info>
                <Symbol size={22}>info</Symbol>
                <span>
                  <Trans>Message requests are off, so all DMs go straight to your list.</Trans>{" "}
                  <a onClick={() => openModal({ type: "settings", config: "user", context: { page: "social" } })}>
                    <Trans>Turn them on</Trans>
                  </a>
                </span>
              </Info>
            }
          >
            <Info>
              <Symbol size={22}>shield</Symbol>
              <span>
                <Trans>
                  DMs from people you're not friends with wait here. They can't see if you've read or ignored them.
                </Trans>
              </span>
            </Info>
          </Show>

          <h4>
            {tab() === "requests" ? t`Pending requests` : tab() === "spam" ? t`Spam` : t`Ignored`} — {list().length}
          </h4>

          <Show
            when={list().length}
            fallback={
              <Empty>
                <Symbol size={40}>mark_email_read</Symbol>
                <strong>
                  {tab() === "requests" ? (
                    <Trans>You're all caught up.</Trans>
                  ) : tab() === "spam" ? (
                    <Trans>No spam. Nice.</Trans>
                  ) : (
                    <Trans>Nothing ignored.</Trans>
                  )}
                </strong>
                <span>
                  <Trans>New message requests will show up here.</Trans>
                </span>
              </Empty>
            }
          >
            <For each={list()}>{(req) => <RequestRow request={req} />}</For>
          </Show>
        </Scroll>
      </main>
    </Base>
  );
}

function RequestRow(props: { request: MessageRequest }) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const [busy, setBusy] = createSignal(false);
  const [user] = createResource(
    () => props.request.user.id,
    (id) => client().users.get(id) ?? client().users.fetch(id).catch(() => undefined),
  );

  const ago = () => {
    const mins = Math.max(1, Math.round((Date.now() - props.request.at) / 60000));
    if (mins < 60) return t`${mins}m ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return t`${hours}h ago`;
    const days = Math.round(hours / 24);
    return days > 30 ? t`>30d ago` : t`${days}d ago`;
  };

  const mutual = () => {
    const count = props.request.mutual_servers;
    return count === 0 ? t`No mutual servers` : count === 1 ? t`1 mutual server` : t`${count} mutual servers`;
  };

  const reasons = () =>
    (props.request.reasons ?? [])
      .map((r) =>
        r === "new_account"
          ? t`New account`
          : r === "links"
            ? t`Suspicious links`
            : r === "mass_dm"
              ? t`Messaging lots of people`
              : r === "reported"
                ? t`Reported by others`
                : r === "flagged"
                  ? t`Flagged account`
                  : "",
      )
      .filter(Boolean);

  async function act(fn: () => Promise<void>, open = false) {
    setBusy(true);
    try {
      await fn();
      if (open) navigate(`/channel/${props.request.channel}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Row onClick={() => navigate(`/channel/${props.request.channel}`)}>
      <Avatar
        size={42}
        src={user()?.animatedAvatarURL}
        fallback={props.request.user.username}
        frame={frameFor(props.request.user.id) ?? undefined}
      />
      <div class="who">
        <strong>
          {props.request.user.display_name || props.request.user.username}
          <span>
            {props.request.user.username}#{props.request.user.discriminator}
          </span>
          <em>{ago()}</em>
        </strong>
        <small>
          <Symbol size={14}>dns</Symbol>
          {mutual()}
          <Show when={props.request.reported}>
            <span class="flag">
              <Trans>You reported this</Trans>
            </span>
          </Show>
          <For each={props.request.reported ? [] : reasons()}>{(r) => <span class="flag">{r}</span>}</For>
        </small>
      </div>
      <div class="actions" onClick={(e) => e.stopPropagation()}>
        <Show when={!props.request.reported}>
          <button
            type="button"
            class="danger"
            disabled={busy()}
            title={t`Report as spam`}
            onClick={() => act(() => reportSpam(props.request.channel))}
          >
            <Symbol size={18}>report</Symbol>
          </button>
        </Show>
        <Show when={!props.request.ignored}>
          <button type="button" class="ghost" disabled={busy()} onClick={() => act(() => ignoreRequest(props.request.channel))}>
            <Trans>Ignore</Trans>
          </button>
        </Show>
        <button type="button" class="accept" disabled={busy()} onClick={() => act(() => acceptRequest(props.request.channel), true)}>
          <Trans>Accept</Trans>
        </button>
      </div>
    </Row>
  );
}

/**
 * Bar shown at the top of a DM that is still a request
 */
export function RequestBar(props: { channelId: string; name: string }) {
  const navigate = useNavigate();
  const [busy, setBusy] = createSignal(false);
  const name = () => props.name;
  return (
    <Bar>
      <Symbol size={20}>mark_email_unread</Symbol>
      <div class="text">
        {(() => {
          const who = name();
          return <Trans>{who} wants to message you. Accept to move this chat to your DMs.</Trans>;
        })()}
      </div>
      <button
        type="button"
        class="danger"
        disabled={busy()}
        onClick={async () => {
          setBusy(true);
          await reportSpam(props.channelId).finally(() => setBusy(false));
          navigate("/message-requests");
        }}
      >
        <Trans>Report spam</Trans>
      </button>
      <button
        type="button"
        class="ghost"
        disabled={busy()}
        onClick={async () => {
          setBusy(true);
          await ignoreRequest(props.channelId).finally(() => setBusy(false));
          navigate("/message-requests");
        }}
      >
        <Trans>Ignore</Trans>
      </button>
      <button
        type="button"
        class="accept"
        disabled={busy()}
        onClick={async () => {
          setBusy(true);
          await acceptRequest(props.channelId).finally(() => setBusy(false));
        }}
      >
        <Trans>Accept</Trans>
      </button>
    </Bar>
  );
}

const Base = styled("div", {
  base: { width: "100%", display: "flex", flexDirection: "column", minHeight: 0 },
});

const Tabs = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    marginLeft: "8px",
    "& .sep": { width: "4px", height: "4px", margin: "0 8px", borderRadius: "50%", background: "var(--md-sys-color-outline)" },
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "32px",
      padding: "0 12px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)" },
    },
    "& button[data-on]": { color: "var(--md-sys-color-on-surface)", background: "color-mix(in srgb, var(--md-sys-color-on-surface) 11%, transparent)" },
    "& button b": {
      minWidth: "18px",
      height: "18px",
      padding: "0 5px",
      display: "grid",
      placeItems: "center",
      borderRadius: "999px",
      fontSize: "11px",
      fontWeight: 900,
      color: "#fff",
      background: "#ef4444",
    },
  },
});

const Scroll = styled("div", {
  base: {
    height: "100%",
    padding: "16px 20px 40px",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    maxWidth: "900px",
    "& h4": {
      margin: "14px 6px 4px",
      fontSize: "11.5px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-outline)",
    },
  },
});

const Info = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "12px 14px",
    borderRadius: "14px",
    fontSize: "13px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    "& > :first-child": { color: "var(--md-sys-color-primary)", flexShrink: 0 },
    "& a": { color: "var(--md-sys-color-primary)", fontWeight: 700, cursor: "pointer" },
  },
});

const Row = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "12px",
    borderRadius: "14px",
    cursor: "pointer",
    transition: "background 0.12s",
    animation: "gangioFadeUp 0.25s ease-out both",
    _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)" },
    "& .who": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "3px" },
    "& .who strong": {
      display: "flex",
      alignItems: "baseline",
      gap: "6px",
      fontSize: "15px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      overflow: "hidden",
      whiteSpace: "nowrap",
    },
    "& .who strong span": { fontSize: "13px", fontWeight: 500, color: "var(--md-sys-color-on-surface-variant)" },
    "& .who strong em": { fontStyle: "normal", fontSize: "11.5px", fontWeight: 500, color: "var(--md-sys-color-outline)" },
    "& .who small": { display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap", fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .who .flag": {
      marginLeft: "4px",
      padding: "1px 8px",
      borderRadius: "999px",
      fontSize: "11px",
      fontWeight: 700,
      color: "var(--md-sys-color-error)",
      background: "color-mix(in srgb, var(--md-sys-color-error) 12%, transparent)",
    },
    "& .danger": {
      display: "grid",
      placeItems: "center",
      color: "var(--md-sys-color-error)",
      background: "color-mix(in srgb, var(--md-sys-color-error) 12%, transparent)",
    },
    "& .actions": { display: "flex", gap: "8px", flexShrink: 0 },
    "& button": {
      height: "34px",
      padding: "0 14px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 800,
      _disabled: { opacity: 0.5, cursor: "default" },
    },
    "& .ghost": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-high)" },
    "& .accept": { color: "#fff", background: "#10b981" },
  },
});

const Empty = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    padding: "56px 16px",
    textAlign: "center",
    color: "var(--md-sys-color-on-surface-variant)",
    "& strong": { fontSize: "15px", color: "var(--md-sys-color-on-surface)" },
    "& span": { fontSize: "13px" },
  },
});

const Bar = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    margin: "8px 16px",
    padding: "10px 12px 10px 14px",
    borderRadius: "14px",
    fontSize: "13px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    "& > :first-child": { color: "var(--md-sys-color-primary)", flexShrink: 0 },
    "& > .text": { flex: 1, minWidth: 0, textAlign: "start" },
    "& button": {
      height: "32px",
      padding: "0 14px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 800,
      _disabled: { opacity: 0.5, cursor: "default" },
    },
    "& .ghost": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
    "& .danger": {
      color: "var(--md-sys-color-error)",
      background: "color-mix(in srgb, var(--md-sys-color-error) 12%, transparent)",
    },
    "& .accept": { color: "#fff", background: "#10b981" },
  },
});
