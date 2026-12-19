import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { useQuery } from "@tanstack/solid-query";
import { For, Show, createMemo, createSignal } from "solid-js";
import type { Server } from "stoat.js";
import { styled } from "styled-system/jsx";

const Box = styled("div", {
  base: {
    display: "grid",
    gap: "12px",
    padding: "16px",
    borderRadius: "12px",
    background: "var(--md-sys-color-surface-container)",
    marginBottom: "14px",
    "& label, & article": {
      display: "flex",
      gap: "10px",
      justifyContent: "space-between",
      alignItems: "center",
      flexWrap: "wrap",
      overflowWrap: "anywhere",
    },
    "& input, & select, & button": {
      background: "var(--md-sys-color-surface-container-high)",
      color: "inherit",
      padding: "8px",
      borderRadius: "8px",
      border: "1px solid var(--gangio-divider)",
      minWidth: 0,
      maxWidth: "100%",
    },
    "& input[type=checkbox]": {
      accentColor: "var(--md-sys-color-primary)",
      width: "18px",
      height: "18px",
    },
    "& small": { color: "var(--md-sys-color-on-surface-variant)" },
    "& button": { cursor: "pointer" },
    "& button:hover": {
      background: "var(--md-sys-color-surface-container-highest)",
    },
  },
});
type Props = { server: Server };
type Level = "all" | "mention" | "none";
function LevelSelect(props: {
  value?: Level;
  inherit?: boolean;
  set: (value?: Level) => void;
}) {
  return (
    <select
      value={props.value ?? ""}
      onChange={(e) =>
        props.set((e.currentTarget.value || undefined) as Level | undefined)
      }
    >
      <Show when={props.inherit}>
        <option value="">Inherit</option>
      </Show>
      <option value="all">All messages</option>
      <option value="mention">Only mentions</option>
      <option value="none">Nothing</option>
    </select>
  );
}

export function ServerPreferences(props: Props) {
  const client = useClient();
  const n = useState().notifications;
  const keys = () => [
    "member_dm_" + props.server.id,
    "bot_dm_" + props.server.id,
  ];
  const privacy = useQuery(() => ({
    queryKey: ["server-privacy", client().user?.id, props.server.id],
    queryFn: () => client().api.post("/sync/settings/fetch", { keys: keys() }),
    retry: false,
  }));
  const [saving, save] = createSignal(false);
  const [failed, fail] = createSignal(false);
  async function change(key: string, allowed: boolean) {
    save(true);
    fail(false);
    try {
      await client().api.post("/sync/settings/set", {
        timestamp: Date.now(),
        [key]: allowed ? "allow" : "deny",
      });
      await privacy.refetch();
    } catch {
      fail(true);
    } finally {
      save(false);
    }
  }
  const prefs = () => n.alerts(props.server.id);
  const [target, choose] = createSignal("");
  const channel = () => props.server.channels.find((c) => c.id === target());
  const category = () =>
    props.server.categories?.find((c) => "cat:" + c.id === target());
  return (
    <>
      <Box>
        <strong>Direct messages</strong>
        <small>
          Friends can still message you. A shared server that allows DMs can
          also let someone reach you.
        </small>
        <Show
          when={privacy.data}
          fallback={
            <button onClick={() => privacy.refetch()}>
              {privacy.isFetching
                ? "Loading…"
                : "Could not load preferences. Retry"}
            </button>
          }
        >
          <For each={keys()}>
            {(key, i) => (
              <label>
                {i() ? "Allow bots" : "Allow members"}
                <input
                  type="checkbox"
                  disabled={saving()}
                  checked={privacy.data?.[key]?.[1] !== "deny"}
                  onChange={(e) => {
                    const el = e.currentTarget;
                    const next = el.checked;
                    el.checked = !next;
                    void change(key, next);
                  }}
                />
              </label>
            )}
          </For>
        </Show>
        <Show when={failed()}>
          <span role="alert">Could not save your preference. Try again.</span>
        </Show>
      </Box>
      <Box>
        <strong>Notifications</strong>
        <label>
          Mute server
          <input
            type="checkbox"
            checked={n.isMuted(props.server)}
            onChange={(e) =>
              n.setServerMute(
                props.server,
                e.currentTarget.checked ? {} : undefined,
              )
            }
          />
        </label>
        <label>
          Notify me about
          <LevelSelect
            value={n.computeForServer(props.server)}
            set={(v) => n.setServer(props.server, v ?? "mention")}
          />
        </label>
        <For each={["mass", "roles", "silent"] as const}>
          {(key) => (
            <label>
              {
                {
                  mass: "Suppress @everyone and @online mentions",
                  roles: "Suppress role mentions",
                  silent: "Silence incoming message sounds",
                }[key]
              }
              <input
                type="checkbox"
                checked={!!prefs()[key]}
                onChange={(e) =>
                  n.updateAlerts(props.server.id, {
                    [key]: e.currentTarget.checked,
                  })
                }
              />
            </label>
          )}
        </For>
        <label>
          Mobile push notifications
          <input
            type="checkbox"
            checked={!prefs().mobileOff}
            onChange={(e) =>
              n.updateAlerts(props.server.id, {
                mobileOff: !e.currentTarget.checked,
              })
            }
          />
        </label>
        <label>
          Mention the author when replying
          <select
            value={prefs().reply ?? ""}
            onChange={(e) =>
              n.updateAlerts(props.server.id, {
                reply: (e.currentTarget.value || undefined) as
                  | "yes"
                  | "no"
                  | undefined,
              })
            }
          >
            <option value="">Use account setting</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </label>
      </Box>
      <Box>
        <strong>Notification overrides</strong>
        <small>
          Channels take priority over categories. Muting the server silences
          both.
        </small>
        <select
          aria-label="Channel or category"
          onChange={(e) => choose(e.currentTarget.value)}
        >
          <option value="">Select a channel or category</option>
          <For each={props.server.categories}>
            {(c) => (
              <option value={"cat:" + c.id}>
                {c.title} · {n.category(props.server, c.id) ?? "inherit"}
              </option>
            )}
          </For>
          <For each={props.server.channels}>
            {(c) => (
              <option value={c.id}>
                #{c.name} · {n.getChannel(c) ?? "inherit"}
              </option>
            )}
          </For>
        </select>
        <Show when={category()}>
          {(c) => (
            <label>
              {c().title}
              <LevelSelect
                inherit
                value={n.category(props.server, c().id)}
                set={(v) => n.setCategory(props.server, c().id, v)}
              />
            </label>
          )}
        </Show>
        <Show when={channel()}>
          {(c) => (
            <label>
              #{c().name}
              <LevelSelect
                inherit
                value={n.getChannel(c())}
                set={(v) => n.setChannel(c(), v)}
              />
            </label>
          )}
        </Show>
      </Box>
    </>
  );
}

export function Audit(props: Props) {
  const client = useClient();
  const query = useQuery(() => ({
    queryKey: ["server-audit", client().user?.id, props.server.id],
    enabled: props.server.havePermission("ManageServer"),
    gcTime: 0,
    retry: false,
    queryFn: async () =>
      (await client().api.get(
        ("/servers/" + props.server.id + "/audit") as never,
      )) as unknown as [number, string, string, string][],
  }));
  const [text, filter] = createSignal("");
  const name = (id: string) =>
    client().users.get(id)?.username ??
    props.server.roles.get(id)?.name ??
    client().channels.get(id)?.name ??
    id;
  return (
    <Show when={props.server.havePermission("ManageServer")}>
      <Box>
        <strong>Recent server actions</strong>
        <small>
          Up to 200 recent moderation, role and channel access events. Logging
          begins with this server update.
        </small>
        <input
          placeholder="Filter by action, name or ID"
          onInput={(e) => filter(e.currentTarget.value.toLowerCase())}
        />
        <button disabled={query.isFetching} onClick={() => query.refetch()}>
          {query.isFetching
            ? "Loading…"
            : query.isError
              ? "Unable to load. Retry"
              : "Refresh"}
        </button>
        <Show when={query.data}>
          <For
            each={query.data?.filter(([, a, action, t]) =>
              [a, action, t, name(a), name(t)]
                .join(" ")
                .toLowerCase()
                .includes(text()),
            )}
            fallback={<small>No matching actions</small>}
          >
            {([time, actor, action, target]) => (
              <article>
                <span title={actor}>
                  {name(actor)} · {action} ·{" "}
                  <span title={target}>{name(target)}</span>
                </span>
                <small>{new Date(time).toLocaleString()}</small>
              </article>
            )}
          </For>
        </Show>
      </Box>
    </Show>
  );
}

export function Moderation(props: Props) {
  const client = useClient();
  const { openModal } = useModals();
  const [text, filter] = createSignal("");
  const [limit, more] = createSignal(40);
  const query = useQuery(() => ({
    queryKey: ["moderation", props.server.id, client().user?.id],
    queryFn: async () => {
      await props.server.syncMembers();
      return true;
    },
  }));
  const members = createMemo(() =>
    client().serverMembers.filter(
      (m) =>
        m.id.server === props.server.id &&
        !!m.user &&
        [m.id.user, m.user?.username, m.nickname].some((s) =>
          s?.toLowerCase().includes(text()),
        ),
    ),
  );
  return (
    <Box>
      <strong>Members · {members().length}</strong>
      <input
        placeholder="Search username, nickname or ID"
        onInput={(e) => {
          filter(e.currentTarget.value.toLowerCase());
          more(40);
        }}
      />
      <Show when={query.isError}>
        <button onClick={() => query.refetch()}>
          Could not load members. Retry
        </button>
      </Show>
      <For each={members().slice(0, limit())}>
        {(m) => (
          <article>
            <span>
              {m.nickname || m.user?.username}{" "}
              <small>@{m.user?.username}</small>
            </span>
            <Show
              when={
                props.server.member &&
                !m.user?.self &&
                m.inferiorTo(props.server.member!)
              }
            >
              <span>
                <Show when={props.server.havePermission("TimeoutMembers")}>
                  <button
                    onClick={() =>
                      openModal({ type: "timeout_member", member: m })
                    }
                  >
                    Timeout
                  </button>
                </Show>
                <Show when={props.server.havePermission("KickMembers")}>
                  <button
                    onClick={() =>
                      openModal({ type: "kick_member", member: m })
                    }
                  >
                    Kick
                  </button>
                </Show>
                <Show when={props.server.havePermission("BanMembers")}>
                  <button
                    onClick={() => openModal({ type: "ban_member", member: m })}
                  >
                    Ban
                  </button>
                </Show>
              </span>
            </Show>
          </article>
        )}
      </For>
      <Show when={members().length > limit()}>
        <button onClick={() => more((v) => v + 40)}>Show more</button>
      </Show>
    </Box>
  );
}
