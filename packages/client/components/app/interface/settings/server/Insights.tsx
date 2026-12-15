import { For, Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { Channel, ChannelWebhook } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { ServerSettingsProps } from "../ServerSettings";
import { EmptyNote, ListItem, PrimaryButton, TextInput } from "../_layout/Fields";
import { SettingsCard } from "../_layout/Rows";

async function post<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`/api/social/public/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

type Stats = {
  members: number;
  online: number;
  joins: { day: string; count: number }[];
  messages: { day: string; count: number }[];
  channels: { id: string; count: number }[];
};

/**
 * Statistics: members, activity and the busiest channels (counts only)
 */
export function ServerStatistics(props: ServerSettingsProps) {
  const state = useState();
  const client = useClient();
  const [stats] = createResource(() =>
    post<Stats>("server-stats", { token: state.auth.getSession()?.token, server: props.server.id }),
  );
  const sum = (rows: { count: number }[]) => rows.reduce((a, r) => a + r.count, 0);
  const channelName = (id: string) => client().channels.get(id)?.name ?? "deleted-channel";

  return (
    <Show
      when={stats()}
      fallback={
        <Show when={stats.error} fallback={<EmptyNote icon="monitoring" title={<Trans>Loading…</Trans>} />}>
          <EmptyNote icon="error" title={<Trans>Couldn't load statistics</Trans>} />
        </Show>
      }
    >
      {(s) => (
        <Page>
          <div class="tiles">
            <Tile>
              <span class="lbl">
                <Trans>Members</Trans>
              </span>
              <strong>{s().members.toLocaleString()}</strong>
            </Tile>
            <Tile>
              <span class="lbl">
                <Trans>Online now</Trans>
              </span>
              <strong>
                <i class="live" />
                {s().online.toLocaleString()}
              </strong>
            </Tile>
            <Tile>
              <span class="lbl">
                <Trans>New members, 14 days</Trans>
              </span>
              <strong>{sum(s().joins).toLocaleString()}</strong>
            </Tile>
            <Tile>
              <span class="lbl">
                <Trans>Messages, 14 days</Trans>
              </span>
              <strong>{sum(s().messages).toLocaleString()}</strong>
            </Tile>
          </div>

          <Chart title={<Trans>Messages per day</Trans>} rows={s().messages} />
          <Chart title={<Trans>New members per day</Trans>} rows={s().joins} />

          <h3>
            <Trans>Busiest channels this week</Trans>
          </h3>
          <SettingsCard>
            <Show
              when={s().channels.length}
              fallback={<EmptyNote icon="forum" title={<Trans>No messages this week</Trans>} />}
            >
              <For each={s().channels}>
                {(c) => (
                  <ListItem
                    media={<Symbol size={20}>tag</Symbol>}
                    title={channelName(c.id)}
                    actions={<span class="count">{c.count.toLocaleString()}</span>}
                  />
                )}
              </For>
            </Show>
          </SettingsCard>
        </Page>
      )}
    </Show>
  );
}

/** Bars for the last 14 days, hover shows the day and count */
function Chart(props: { title: unknown; rows: { day: string; count: number }[] }) {
  const max = () => Math.max(1, ...props.rows.map((r) => r.count));
  const label = (day: string) =>
    new Date(day + "T00:00:00Z").toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return (
    <ChartBase>
      <h3>{props.title as never}</h3>
      <div class="bars">
        <For each={props.rows}>
          {(r) => (
            <div class="col" title={`${label(r.day)}: ${r.count.toLocaleString()}`}>
              <span class="n">{r.count || ""}</span>
              <span class="bar" style={{ height: `${Math.max(2, (r.count / max()) * 100)}%` }} />
            </div>
          )}
        </For>
      </div>
      <div class="axis">
        <span>{label(props.rows[0]?.day ?? "")}</span>
        <span>{label(props.rows[props.rows.length - 1]?.day ?? "")}</span>
      </div>
    </ChartBase>
  );
}

/**
 * Every webhook in the server, grouped by channel
 */
export function ServerWebhooks(props: ServerSettingsProps) {
  const { openModal } = useModals();
  const channels = () =>
    props.server.channels.filter((c) => c.type === "TextChannel" && c.havePermission("ManageWebhooks"));
  const [all] = createResource(async () => {
    const rows: { channel: Channel; hooks: ChannelWebhook[] }[] = [];
    for (const c of channels()) {
      const hooks = await c.fetchWebhooks().catch(() => []);
      if (hooks.length) rows.push({ channel: c, hooks });
    }
    return rows;
  });

  const open = (c: Channel) => openModal({ type: "settings", config: "channel", context: c, page: "webhooks" });

  return (
    <Page>
      <p class="lead">
        <Trans>
          Webhooks post messages into a channel from other apps, like GitHub or a game server. Open a channel to add
          one.
        </Trans>
      </p>
      <Show when={!all.loading} fallback={<EmptyNote icon="webhook" title={<Trans>Loading…</Trans>} />}>
        <Show
          when={all()?.length}
          fallback={
            <EmptyNote
              icon="webhook"
              title={<Trans>No webhooks yet</Trans>}
              text={<Trans>Pick a channel below to create the first one.</Trans>}
            />
          }
        >
          <For each={all()}>
            {(row) => (
              <>
                <h3>#{row.channel.name}</h3>
                <SettingsCard>
                  <For each={row.hooks}>
                    {(h) => (
                      <ListItem
                        media={<Symbol size={22}>webhook</Symbol>}
                        title={h.name}
                        onClick={() => open(row.channel)}
                        actions={<Symbol size={20}>chevron_right</Symbol>}
                      />
                    )}
                  </For>
                </SettingsCard>
              </>
            )}
          </For>
        </Show>
      </Show>
      <h3>
        <Trans>Channels</Trans>
      </h3>
      <SettingsCard>
        <For each={channels()}>
          {(c) => (
            <ListItem
              media={<Symbol size={20}>tag</Symbol>}
              title={c.name}
              onClick={() => open(c)}
              actions={<Symbol size={20}>add</Symbol>}
            />
          )}
        </For>
      </SettingsCard>
    </Page>
  );
}

/**
 * Vanity URL: a short, readable invite link for the server
 */
export function VanityUrl(props: ServerSettingsProps) {
  const { t } = useLingui();
  const state = useState();
  const token = () => state.auth.getSession()?.token;
  const [current, { mutate }] = createResource(() =>
    post<{ code: string | null }>("vanity/get", { token: token(), server: props.server.id }).then((r) => r.code),
  );
  const [draft, setDraft] = createSignal<string>();
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const [copied, setCopied] = createSignal(false);

  const value = () => draft() ?? current() ?? "";
  const link = (code: string) => `${location.origin}/invite/${code}`;

  async function save(code: string | null) {
    setBusy(true);
    setError();
    try {
      let invite: string | undefined;
      if (code) {
        // the name points at a real invite, made through the normal API
        const channel =
          props.server.channels.find((c) => c.type === "TextChannel" && c.havePermission("InviteOthers")) ??
          props.server.channels.find((c) => c.type === "TextChannel");
        if (!channel) throw new Error(t`This server has no text channel to invite people to.`);
        invite = (await channel.createInvite())._id;
      }
      const r = await post<{ code: string | null }>("vanity/set", {
        token: token(),
        server: props.server.id,
        code,
        invite,
      });
      mutate(r.code);
      setDraft();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      <p class="lead">
        <Trans>Give your server an easy link to share, like gangio.chromemt2.fun/invite/your-name.</Trans>
      </p>
      <SettingsCard>
        <div class="vanity">
          <span class="prefix">{location.host}/invite/</span>
          <TextInput
            value={value()}
            maxLength={24}
            placeholder={t`your-name`}
            onInput={(e) => setDraft(e.currentTarget.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
          />
        </div>
      </SettingsCard>
      <Show when={error()}>
        <span class="err">{error()}</span>
      </Show>
      <div class="row">
        <PrimaryButton disabled={busy() || value().length < 3 || value() === current()} onClick={() => save(value())}>
          <Trans>Save</Trans>
        </PrimaryButton>
        <Show when={current()}>
          {(code) => (
            <>
              <button
                class="ghost"
                onClick={() => {
                  navigator.clipboard.writeText(link(code()));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                <Symbol size={18}>{copied() ? "check" : "content_copy"}</Symbol>
                <Show when={copied()} fallback={<Trans>Copy link</Trans>}>
                  <Trans>Copied</Trans>
                </Show>
              </button>
              <button class="ghost danger" disabled={busy()} onClick={() => save(null)}>
                <Trans>Remove</Trans>
              </button>
            </>
          )}
        </Show>
      </div>
    </Page>
  );
}

const Page = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    "& h3": {
      margin: "10px 0 0",
      fontSize: "12px",
      fontWeight: 800,
      letterSpacing: "0.05em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .lead": { margin: 0, fontSize: "14px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .tiles": { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: "10px" },
    "& .count": { fontSize: "14px", fontWeight: 800, fontVariantNumeric: "tabular-nums" },
    "& .vanity": { display: "flex", alignItems: "center", gap: "4px", padding: "10px 14px" },
    "& .vanity > :last-child": { flex: 1 },
    "& .prefix": { fontSize: "14px", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
    "& .err": { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-error)" },
    "& .row": { display: "flex", gap: "8px", alignItems: "center" },
    "& .ghost": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "40px",
      padding: "0 14px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .danger": { _hover: { color: "#fff", background: "var(--md-sys-color-error)" } },
  },
});

const Tile = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    padding: "14px 16px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container)",
    "& .lbl": { fontSize: "12px", fontWeight: 700, color: "var(--md-sys-color-on-surface-variant)" },
    "& strong": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      fontSize: "24px",
      fontWeight: 900,
      fontVariantNumeric: "tabular-nums",
    },
    "& .live": { width: "8px", height: "8px", borderRadius: "50%", background: "#10b981" },
  },
});

const ChartBase = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "14px 16px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container)",
    "& h3": { margin: 0 },
    "& .bars": { display: "flex", alignItems: "flex-end", gap: "6px", height: "120px" },
    "& .col": {
      flex: 1,
      height: "100%",
      display: "flex",
      flexDirection: "column",
      justifyContent: "flex-end",
      alignItems: "center",
      gap: "4px",
    },
    "& .n": { fontSize: "10.5px", fontWeight: 700, color: "var(--md-sys-color-on-surface-variant)" },
    "& .bar": {
      width: "100%",
      borderRadius: "4px 4px 2px 2px",
      background: "var(--md-sys-color-primary)",
      transition: "filter 0.15s",
    },
    "& .col:hover .bar": { filter: "brightness(1.2)" },
    "& .axis": {
      display: "flex",
      justifyContent: "space-between",
      fontSize: "11.5px",
      color: "var(--md-sys-color-outline)",
    },
  },
});
