import { For, Match, Show, Switch, createEffect, createMemo, createSignal, on, onCleanup, onMount } from "solid-js";
import { useQuery } from "@tanstack/solid-query";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useNavigate } from "@solidjs/router";
import type { Channel } from "stoat.js";
import { styled } from "styled-system/jsx";

import { DraftMessages, Messages, useClearFailed } from "@revolt/app";
import { useClient } from "@revolt/client";
import {
  NEW_THREAD_EVENT,
  type ThreadPerms,
  type ThreadStat,
  addToThread,
  createThread,
  deleteMyThreadMessages,
  deleteThread,
  joinThread,
  leaveThread,
  listThreads,
  removeFromThread,
  threadHref,
  threadInfo,
  threadMembers,
  threadParent,
  threadPerms,
  threadServerId,
  threadsOf,
  updateThread,
} from "@revolt/common/lib/threads";
import { useState } from "@revolt/state";
import type { NotificationState } from "@revolt/state/stores/NotificationOptions";
import { Avatar, TypingIndicator } from "@revolt/ui";
import { SolidIcon } from "@revolt/ui/components/utils/SolidIcon";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { MessageComposition } from "./text/Composition";


const ago = (ulidOrIso: string | null | undefined) => {
  if (!ulidOrIso) return "";
  let ms: number;
  if (/^[0-9A-Z]{26}$/.test(ulidOrIso)) {
    const chars = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    ms = 0;
    for (const c of ulidOrIso.slice(0, 10)) ms = ms * 32 + chars.indexOf(c);
  } else ms = new Date(ulidOrIso).getTime();
  const d = new Date(ms);
  const today = new Date();
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === today.toDateString() ? time : `${d.toLocaleDateString()} ${time}`;
};

function useToken() {
  const state = useState();
  return () => state.auth.getSession()?.token;
}

// ---------- shared state: what you may do per server, and who's in each thread ----------

function usePerms(serverId: () => string | undefined) {
  const token = useToken();
  const client = useClient();
  const q = useQuery(() => {
    const id = serverId();
    const me = client().user?.id;
    const roles = id ? client().servers.get(id)?.member?.roles : undefined;
    return {
      queryKey: ["thread-permissions", id, me, roles],
      enabled: !!(id && me && token()),
      queryFn: () => threadPerms(token(), id!),
      staleTime: 15000,
      retry: 1,
    };
  });
  return Object.assign(() => q.data as ThreadPerms | undefined, {
    failed: () => q.isError,
    retry: () => void q.refetch(),
  });
}

type Members = { members: string[]; creator: string; private: boolean };
const [membersMap, setMembersMap] = createSignal<Record<string, Members>>({});
async function refreshMembers(token: string | undefined, id: string) {
  try {
    const r = await threadMembers(token, id);
    setMembersMap((m) => ({ ...m, [id]: r }));
  } catch {
    // not ours to see
  }
}
/** Members of a thread, refreshed whenever the thread changes */
function useMembers(channel: () => Channel) {
  const token = useToken();
  createEffect(on(() => channel()?.id, (id) => id && refreshMembers(token(), id)));
  return () => membersMap()[channel()?.id ?? ""] as Members | undefined;
}

/** Wait for a channel to show up on the client (a private thread you were just added to) */
async function waitForChannel(client: ReturnType<ReturnType<typeof useClient>>, id: string) {
  for (let i = 0; i < 30 && !client.channels.get(id); i++) await new Promise((r) => setTimeout(r, 100));
  return client.channels.get(id);
}

/** Popover anchored under a header button, closes on outside click and Escape */
function Pop(props: { anchor: HTMLElement; onClose: () => void; width: number; children: any }) {
  let ref!: HTMLDivElement;
  const r = props.anchor.getBoundingClientRect();
  const left = Math.max(8, Math.min(window.innerWidth - props.width - 8, r.right - props.width / 2 - r.width / 2));
  onMount(() => {
    const down = (e: MouseEvent) => !ref.contains(e.target as Node) && !props.anchor.contains(e.target as Node) && props.onClose();
    const key = (e: KeyboardEvent) => e.key === "Escape" && props.onClose();
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    onCleanup(() => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    });
  });
  return (
    <Portal>
      <Panel ref={ref} style={{ top: `${r.bottom + 8}px`, left: `${left}px`, width: `${props.width}px` }}>
        {props.children}
      </Panel>
    </Portal>
  );
}

/**
 * Threads button in a channel header: list, search and start threads.
 * With openPanel, picking a thread opens it beside the channel.
 */
export function ThreadsButton(props: { channel: Channel; openPanel?: (id: string) => void }) {
  const { t } = useLingui();
  const client = useClient();
  const [open, setOpen] = createSignal(false);
  const [creating, setCreating] = createSignal(false);
  const [origin, setOrigin] = createSignal("");
  let btn!: HTMLButtonElement;

  // the parent when we're inside a thread
  const parent = () => threadParent(props.channel, client()) ?? props.channel;

  onMount(() => {
    const go = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.channelId && detail.channelId !== props.channel.id) return;
      setOrigin(detail?.link ?? "");
      setCreating(true);
      setOpen(true);
    };
    window.addEventListener(NEW_THREAD_EVENT, go);
    onCleanup(() => window.removeEventListener(NEW_THREAD_EVENT, go));
  });

  return (
    <>
      <span style={{ display: "inline-flex" }} use:floating={{ tooltip: { placement: "bottom", content: t`Threads` } }}>
        <HeaderBtn
          ref={btn}
          data-on={open() ? "" : undefined}
          aria-label={t`Threads`}
          onClick={() => {
            setOrigin("");
            setCreating(false);
            setOpen((v) => !v);
          }}
        >
          <SolidIcon name="threads" size={20} />
        </HeaderBtn>
      </span>
      <Show when={open()}>
        <Pop anchor={btn} width={560} onClose={() => setOpen(false)}>
          <Show
            when={creating()}
            fallback={
              <ThreadList
                parent={parent()}
                onCreate={() => setCreating(true)}
                onPick={() => setOpen(false)}
                openPanel={parent().id === props.channel.id ? props.openPanel : undefined}
              />
            }
          >
            <NewThread
              origin={origin()}
              parent={parent()}
              onBack={() => setCreating(false)}
              onDone={(id) => {
                setOpen(false);
                if (parent().id === props.channel.id && props.openPanel) props.openPanel(id);
              }}
            />
          </Show>
        </Pop>
      </Show>
    </>
  );
}

interface Row {
  id: string;
  name: string;
  info: { creator: string; closed: boolean; locked: boolean; private: boolean };
  stat?: ThreadStat;
  channel?: Channel;
}

function ThreadList(props: { parent: Channel; onCreate: () => void; onPick: () => void; openPanel?: (id: string) => void }) {
  const { t } = useLingui();
  const token = useToken();
  const client = useClient();
  const navigate = useNavigate();
  const [query, setQuery] = createSignal("");
  const [tab, setTab] = createSignal<"active" | "closed">("active");
  const [error, setError] = createSignal<string>();
  // a plain signal, not createResource: reading a resource here suspends the
  // whole channel view (it blanked to a spinner every time the list opened)
  const [data, setData] = createSignal<{ threads: ThreadStat[] }>();
  const [reload, retry] = createSignal(0);
  const [listError, setListError] = createSignal<string>();
  createEffect(() => {
    const server = props.parent.serverId;
    reload();
    setData();
    setListError();
    if (!server) return;
    let active = true;
    onCleanup(() => { active = false; });
    listThreads(token(), server)
      .then(result => { if (active) setData(result); })
      .catch(e => { if (active) setListError(e?.message || "Could not load threads"); });
  });
  const perms = usePerms(() => props.parent.serverId);
  const stat = (id: string) => data()?.threads.find((s) => s.id === id);

  const rows = createMemo<Row[]>(() => {
    const seen = new Set<string>();
    const out: Row[] = threadsOf(props.parent, true, client()).map((c) => {
      seen.add(c.id);
      return { id: c.id, name: c.name ?? "", info: threadInfo(c)!, stat: stat(c.id), channel: c };
    });
    // private threads a moderator isn't in yet
    for (const s of data()?.threads ?? []) {
      if (seen.has(s.id) || s.parent !== props.parent.id || !s.private) continue;
      out.push({
        id: s.id,
        name: s.name ?? "",
        info: { creator: s.creator, closed: !!s.closed, locked: !!s.locked, private: true },
        stat: s,
      });
    }
    const q = query().trim().toLowerCase();
    return out.filter((r) => r.info.closed === (tab() === "closed") && (!q || r.name.toLowerCase().includes(q)));
  });
  const joined = () => rows().filter((r) => r.stat?.joined || (r.info.private && r.channel));
  const others = () => rows().filter((r) => !(r.stat?.joined || (r.info.private && r.channel)));

  async function pick(r: Row) {
    setError();
    let channel = r.channel;
    if (!channel) {
      try {
        await joinThread(token(), r.id);
        channel = await waitForChannel(client(), r.id);
      } catch (e) {
        return setError((e as Error).message);
      }
      if (!channel) return setError(t`Couldn't open the thread, try again`);
    }
    props.onPick();
    if (props.openPanel) props.openPanel(channel.id);
    else navigate(threadHref(channel, client()));
  }

  const RowView = (p: { r: Row }) => {
    const s = () => p.r.stat;
    return (
      <button class="row" onClick={() => pick(p.r)}>
        <span class="title">
          <Show when={p.r.info.private}>
            <Symbol size={15}>lock</Symbol>
          </Show>
          {p.r.name}
          <Show when={!p.r.channel}>
            <span class="tag">
              <Trans>Join</Trans>
            </span>
          </Show>
        </span>
        <span class="meta">
          <Show when={p.r.info.locked}>
            <Symbol size={14}>block</Symbol>
          </Show>
          <Show when={s()}>
            {s()!.count === 1 ? t`1 message` : t`${s()!.count} messages`}
            <span class="dot">·</span>
          </Show>
          {client().users.get(p.r.info.creator)?.displayName ?? ""}
          <span class="dot">·</span>
          {ago(p.r.channel?.lastMessageId ?? s()?.last ?? s()?.at)}
        </span>
      </button>
    );
  };

  return (
    <>
      <div class="head">
        <SolidIcon name="threads" size={20} />
        <strong>
          <Trans>Threads</Trans>
        </strong>
        <span class="grow" />
        <Show when={perms.failed()}><button onClick={perms.retry}>Retry permissions</button></Show>
        <Show when={perms()?.create || perms()?.private}>
          <button class="primary" onClick={props.onCreate}>
            <Trans>Create thread</Trans>
          </button>
        </Show>
      </div>
      <div class="body">
        <label class="search">
          <Symbol size={18}>search</Symbol>
          <input placeholder={t`Search threads`} value={query()} onInput={(e) => setQuery(e.currentTarget.value)} />
        </label>
        <div class="tabs" data-at={tab()}>
          <span class="pill" />
          <button data-on={tab() === "active" ? "" : undefined} onClick={() => setTab("active")}>
            <Trans>Active</Trans>
          </button>
          <button data-on={tab() === "closed" ? "" : undefined} onClick={() => setTab("closed")}>
            <Trans>Closed</Trans>
          </button>
        </div>
        <Show when={error()}>
          <span class="error">{error()}</span>
        </Show>
        <div class="list">
          <Show when={!data() && !listError()}><span role="status">Loading threads…</span></Show>
          <Show when={listError()}><span class="error">{listError()}</span><button onClick={() => retry(n => n + 1)}>Retry</button></Show>
          <Show
            when={rows().length || !data()}
            fallback={
              <div class="empty">
                <span class="ico">
                  <Symbol size={28}>forum</Symbol>
                </span>
                <strong>
                  <Show when={tab() === "active"} fallback={<Trans>No closed threads</Trans>}>
                    <Trans>No threads yet</Trans>
                  </Show>
                </strong>
                <span>
                  <Trans>Threads keep side conversations tidy, without burying the channel.</Trans>
                </span>
              </div>
            }
          >
            <Show when={joined().length}>
              <div class="group">
                <Trans>Joined</Trans>
              </div>
              <For each={joined()}>{(r) => <RowView r={r} />}</For>
            </Show>
            <Show when={others().length}>
              <Show when={joined().length}>
                <div class="group">
                  <Trans>Other threads</Trans>
                </div>
              </Show>
              <For each={others()}>{(r) => <RowView r={r} />}</For>
            </Show>
          </Show>
        </div>
      </div>
    </>
  );
}

function NewThread(props: { origin?: string; parent: Channel; onBack: () => void; onDone: (id: string) => void }) {
  const { t } = useLingui();
  const token = useToken();
  const client = useClient();
  const navigate = useNavigate();
  const perms = usePerms(() => props.parent.serverId);
  const [name, setName] = createSignal("");
  const [message, setMessage] = createSignal(props.origin ?? "");
  const [priv, setPriv] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  let input!: HTMLInputElement;
  onMount(() => setTimeout(() => input?.focus(), 30));
  // only private threads allowed: start there
  createEffect(() => perms() && !perms()!.create && perms()!.private && setPriv(true));

  const [created, setCreated] = createSignal<string>();
  async function create() {
    if (!name().trim() || busy()) return;
    setBusy(true);
    setError();
    try {
      const id = created() ?? (await createThread(token(), props.parent.id, name().trim(), { private: priv() })).id;
      setCreated(id);
      const channel = await waitForChannel(client(), id);
      const first = message().trim();
      if (first) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (client().api as any).post(`/channels/${id}/messages`, { content: first });
      }
      props.onDone(id);
      navigate(channel ? threadHref(channel, client()) : `/server/${props.parent.serverId}/channel/${id}`);
    } catch (e) {
      setError((created() ? "Thread created. The first message did not send. " : "") + (e as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <div class="head">
        <button class="back" aria-label={t`Back`} onClick={props.onBack}>
          <Symbol size={20}>arrow_back</Symbol>
        </button>
        <strong>
          <Trans>New thread</Trans>
        </strong>
        <span class="grow" />
        <span class="where">
          <Symbol size={16}>grid_3x3</Symbol>
          {props.parent.name}
        </span>
      </div>
      <div class="body form">
        <span class="big">
          <Symbol size={30}>{priv() ? "lock" : "forum"}</Symbol>
        </span>
        <label class="field">
          <span>
            <Trans>Thread name</Trans>
          </span>
          <input
            ref={input}
            disabled={busy() || !!created()}
            maxLength={100}
            placeholder={t`New thread`}
            value={name()}
            onInput={(e) => setName(e.currentTarget.value)}
            onKeyDown={(e) => e.key === "Enter" && create()}
          />
        </label>
        <label class="field">
          <span>
            <Trans>First message</Trans>
          </span>
          <textarea
            rows={3}
            maxLength={2000}
            placeholder={t`Enter a message to start the conversation!`}
            value={message()}
            onInput={(e) => setMessage(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                create();
              }
            }}
          />
        </label>
        <Show when={perms()?.private && !created()}>
          <button
            type="button"
            class="toggle"
            role="switch"
            aria-checked={priv()}
            disabled={!perms()?.create}
            onClick={() => setPriv((v) => !v)}
          >
            <span class="text">
              <strong>
                <Trans>Private thread</Trans>
              </strong>
              <span>
                <Trans>Only people you add and moderators can see it.</Trans>
              </span>
            </span>
            <span class="switch" data-on={priv() ? "" : undefined}>
              <i />
            </span>
          </button>
        </Show>
        <Show when={error()}>
          <span class="error">{error()}</span>
        </Show>
        <button class="primary wide" disabled={!name().trim() || busy()} onClick={create}>
          <Show when={busy()} fallback={created() ? "Retry first message" : <Trans>Create thread</Trans>}>
            <Trans>Creating…</Trans>
          </Show>
        </button>
      </div>
    </>
  );
}

/**
 * Title for a thread: "# parent › thread"
 */
export function ThreadTitle(props: { channel: Channel }) {
  const navigate = useNavigate();
  const client = useClient();
  const parent = () => threadParent(props.channel, client());
  return (
    <Crumb>
      <button class="parent" onClick={() => parent() && navigate(`/server/${parent()!.serverId}/channel/${parent()!.id}`)}>
        <Symbol size={20}>grid_3x3</Symbol>
        {parent()?.name ?? "…"}
      </button>
      <Symbol size={18}>chevron_right</Symbol>
      <Symbol size={20}>{threadInfo(props.channel)?.private ? "lock" : "forum"}</Symbol>
      <span class="name">{props.channel.name}</span>
      <Show when={threadInfo(props.channel)?.locked}>
        <Symbol size={16}>block</Symbol>
      </Show>
    </Crumb>
  );
}

/**
 * Join pill for a public thread you aren't in
 */
export function ThreadJoinButton(props: { channel: Channel }) {
  const token = useToken();
  const client = useClient();
  const members = useMembers(() => props.channel);
  const [busy, setBusy] = createSignal(false);
  const show = () => {
    const m = members();
    return !!m && !m.private && !m.members.includes(client().user!.id);
  };
  return (
    <Show when={show()}>
      <JoinPill
        disabled={busy()}
        onClick={async () => {
          setBusy(true);
          await joinThread(token(), props.channel.id).catch(() => {});
          await refreshMembers(token(), props.channel.id);
          setBusy(false);
        }}
      >
        <Symbol size={18}>login</Symbol>
        <Trans>Join thread</Trans>
      </JoinPill>
    </Show>
  );
}

/**
 * People in a thread: list, add people, remove (moderators), join and leave
 */
export function ThreadMembersButton(props: { channel: Channel }) {
  const { t } = useLingui();
  const token = useToken();
  const client = useClient();
  const members = useMembers(() => props.channel);
  const perms = usePerms(() => threadServerId(props.channel, client()));
  const [open, setOpen] = createSignal(false);
  const [adding, setAdding] = createSignal(false);
  const [query, setQuery] = createSignal("");
  const [error, setError] = createSignal<string>();
  let btn!: HTMLButtonElement;

  const me = () => client().user!.id;
  const list = () => members()?.members ?? [];
  const isIn = () => list().includes(me());
  const info = () => threadInfo(props.channel);
  const canRemove = () => !!perms()?.manage || (!!info()?.private && info()?.creator === me());
  const server = () => client().servers.get(threadServerId(props.channel, client()) ?? "");
  const nameOf = (id: string) =>
    client().serverMembers.getByKey({ server: server()?.id ?? "", user: id })?.displayName ??
    client().users.get(id)?.displayName ??
    "…";

  // members of the server not in the thread yet, for Add people
  // a plain signal, not a resource: nothing in a channel header may suspend
  const [loading, setLoading] = createSignal(false);
  const [loadedAt, setLoadedAt] = createSignal(0);
  createEffect(
    on(adding, (on) => {
      const s = server();
      if (!on || !s) return;
      setLoading(true);
      s.fetchMembers()
        .catch(() => null)
        .finally(() => {
          setLoading(false);
          setLoadedAt(Date.now());
        });
    }),
  );
  const candidates = createMemo(() => {
    loadedAt();
    const q = query().trim().toLowerCase();
    const s = server();
    if (!s) return [];
    return client()
      .serverMembers.filter((m) => m.id.server === s.id && !list().includes(m.id.user) && !m.user?.bot)
      .filter((m) => !q || (m.displayName ?? "").toLowerCase().includes(q) || (m.user?.username ?? "").toLowerCase().includes(q))
      .slice(0, 40);
  });

  async function act(fn: () => Promise<unknown>) {
    setError();
    try {
      await fn();
      await refreshMembers(token(), props.channel.id);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <span style={{ display: "inline-flex" }} use:floating={{ tooltip: { placement: "bottom", content: t`Thread members` } }}>
        <HeaderBtn
          ref={btn}
          data-on={open() ? "" : undefined}
          aria-label={t`Thread members`}
          onClick={() => {
            setAdding(false);
            setOpen((v) => !v);
          }}
        >
          <SolidIcon name="users" size={20} />
          <Show when={list().length}>
            <span class="count">{list().length}</span>
          </Show>
        </HeaderBtn>
      </span>
      <Show when={open()}>
        <Pop anchor={btn} width={340} onClose={() => setOpen(false)}>
          <Show
            when={!adding()}
            fallback={
              <>
                <div class="head">
                  <button class="back" aria-label={t`Back`} onClick={() => setAdding(false)}>
                    <Symbol size={20}>arrow_back</Symbol>
                  </button>
                  <strong>
                    <Trans>Add people</Trans>
                  </strong>
                </div>
                <div class="body">
                  <label class="search">
                    <Symbol size={18}>search</Symbol>
                    <input autofocus placeholder={t`Search members`} value={query()} onInput={(e) => setQuery(e.currentTarget.value)} />
                  </label>
                  <Show when={error()}>
                    <span class="error">{error()}</span>
                  </Show>
                  <div class="list short">
                    <Show when={candidates().length} fallback={<span class="note">{loading() ? "…" : <Trans>No one else to add</Trans>}</span>}>
                      <For each={candidates()}>
                        {(m) => (
                          <button class="person" onClick={() => act(() => addToThread(token(), props.channel.id, [m.id.user]))}>
                            <Avatar size={30} src={m.user?.animatedAvatarURL} fallback={m.displayName} />
                            <span class="who">{m.displayName}</span>
                            <Symbol size={18}>person_add</Symbol>
                          </button>
                        )}
                      </For>
                    </Show>
                  </div>
                </div>
              </>
            }
          >
            <div class="head">
              <Symbol>group</Symbol>
              <strong>
                <Trans>Thread members</Trans>
              </strong>
              <span class="grow" />
              <Show when={isIn() || perms()?.manage}>
                <button class="primary small" onClick={() => setAdding(true)}>
                  <Trans>Add people</Trans>
                </button>
              </Show>
            </div>
            <div class="body">
              <Show when={error()}>
                <span class="error">{error()}</span>
              </Show>
              <div class="list short">
                <For each={list()}>
                  {(id) => (
                    <div class="person">
                      <Avatar size={30} src={client().users.get(id)?.animatedAvatarURL} fallback={nameOf(id)} />
                      <span class="who">
                        {nameOf(id)}
                        <Show when={id === members()?.creator}>
                          <span class="tag">
                            <Trans>Starter</Trans>
                          </span>
                        </Show>
                      </span>
                      <Show when={canRemove() && id !== me()}>
                        <button
                          class="x"
                          aria-label={t`Remove from thread`}
                          onClick={() => act(() => removeFromThread(token(), props.channel.id, id))}
                        >
                          <Symbol size={18}>close</Symbol>
                        </button>
                      </Show>
                    </div>
                  )}
                </For>
              </div>
              <Show
                when={isIn()}
                fallback={
                  <Show when={!info()?.private}>
                    <button class="primary wide" onClick={() => act(() => joinThread(token(), props.channel.id))}>
                      <Trans>Join thread</Trans>
                    </button>
                  </Show>
                }
              >
                <Show when={!info()?.private}>
                  <button class="ghost wide" onClick={() => act(() => leaveThread(token(), props.channel.id))}>
                    <Trans>Leave thread</Trans>
                  </button>
                </Show>
              </Show>
            </div>
          </Show>
        </Pop>
      </Show>
    </>
  );
}

/**
 * ⋯ for a thread: open in full view, join / leave, mute, notifications,
 * edit, close, lock, delete, delete my messages, copy link
 */
export function ThreadMenuButton(props: { channel: Channel; inPanel?: boolean; onClosePanel?: () => void }) {
  const { t } = useLingui();
  const token = useToken();
  const client = useClient();
  const state = useState();
  const navigate = useNavigate();
  const members = useMembers(() => props.channel);
  const perms = usePerms(() => threadServerId(props.channel, client()));
  const [open, setOpen] = createSignal(false);
  const [view, setView] = createSignal<"menu" | "edit" | "notify">("menu");
  const [confirm, setConfirm] = createSignal<"delete" | "purge" | "leave">();
  const [error, setError] = createSignal<string>();
  let btn!: HTMLButtonElement;

  const info = () =>
    threadInfo(props.channel) ?? { parent: "", creator: "", closed: false, locked: false, private: false };
  const me = () => client().user!.id;
  const mine = () => info().creator === me();
  const mod = () => !!perms()?.manage;
  const joined = () => !!members()?.members.includes(me());
  const muted = () => state.notifications.isChannelMuted(props.channel);
  const level = () => state.notifications.getChannel(props.channel);
  const parentHref = () => {
    const p = threadParent(props.channel, client());
    return p ? `/server/${p.serverId}/channel/${p.id}` : "/app";
  };

  const run = async (fn: () => Promise<unknown>, close = true) => {
    setError();
    try {
      await fn();
      if (close) setOpen(false);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const levels = (): { value: NotificationState | undefined; label: string }[] => [
    { value: undefined, label: t`Use the channel's setting` },
    { value: "all", label: t`All messages` },
    { value: "mention", label: t`Only mentions` },
    { value: "none", label: t`Nothing` },
  ];

  return (
    <>
      <span style={{ display: "inline-flex" }} use:floating={{ tooltip: { placement: "bottom", content: t`Thread options` } }}>
        <HeaderBtn
          ref={btn}
          data-on={open() ? "" : undefined}
          aria-label={t`Thread options`}
          onClick={() => {
            setView("menu");
            setConfirm();
            setError();
            setOpen((v) => !v);
          }}
        >
          <SolidIcon name="more" size={20} />
        </HeaderBtn>
      </span>
      <Show when={open()}>
        <Pop anchor={btn} width={270} onClose={() => setOpen(false)}>
          <div class="menu">
            <Switch>
              <Match when={view() === "edit"}>
                <form
                  class="rename"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = (e.currentTarget.elements.namedItem("name") as HTMLInputElement).value;
                    run(() => updateThread(token(), props.channel.id, { name: v }));
                  }}
                >
                  <input name="name" maxLength={100} value={props.channel.name ?? ""} autofocus />
                  <button class="primary" type="submit">
                    <Trans>Save</Trans>
                  </button>
                </form>
              </Match>
              <Match when={view() === "notify"}>
                <button class="item" onClick={() => setView("menu")}>
                  <span class="lead">
                    <Symbol size={18}>arrow_back</Symbol>
                    <Trans>Notification settings</Trans>
                  </span>
                </button>
                <div class="sep" />
                <For each={levels()}>
                  {(l) => (
                    <button
                      class="item"
                      role="radio"
                      aria-checked={level() === l.value}
                      onClick={() => {
                        state.notifications.setChannel(props.channel, l.value);
                        setOpen(false);
                      }}
                    >
                      {l.label}
                      <Symbol size={18}>{level() === l.value ? "radio_button_checked" : "radio_button_unchecked"}</Symbol>
                    </button>
                  )}
                </For>
              </Match>
              <Match when={view() === "menu"}>
                <Show when={props.inPanel}>
                  <button
                    class="item"
                    onClick={() => {
                      setOpen(false);
                      props.onClosePanel?.();
                      navigate(threadHref(props.channel, client()));
                    }}
                  >
                    <Trans>Open in full view</Trans>
                    <Symbol size={18}>open_in_full</Symbol>
                  </button>
                  <div class="sep" />
                </Show>

                <Show when={joined()}>
                  <button
                    class="item"
                    onClick={() => {
                      state.notifications.setChannelMute(props.channel, muted() ? undefined : {});
                      setOpen(false);
                    }}
                  >
                    <Show when={muted()} fallback={<Trans>Mute thread</Trans>}>
                      <Trans>Unmute thread</Trans>
                    </Show>
                    <Symbol size={18}>{muted() ? "notifications" : "notifications_off"}</Symbol>
                  </button>
                  <button class="item" onClick={() => setView("notify")}>
                    <Trans>Notification settings</Trans>
                    <Symbol size={18}>chevron_right</Symbol>
                  </button>
                  <div class="sep" />
                </Show>

                <Show when={mine() || mod()}>
                  <button class="item" onClick={() => setView("edit")}>
                    <Trans>Edit thread</Trans>
                    <Symbol size={18}>edit</Symbol>
                  </button>
                  <button class="item" onClick={() => run(() => updateThread(token(), props.channel.id, { closed: !info().closed }))}>
                    <Show when={info().closed} fallback={<Trans>Close thread</Trans>}>
                      <Trans>Reopen thread</Trans>
                    </Show>
                    <Symbol size={18}>{info().closed ? "unarchive" : "archive"}</Symbol>
                  </button>
                </Show>
                <Show when={mod()}>
                  <button class="item" onClick={() => run(() => updateThread(token(), props.channel.id, { locked: !info().locked }))}>
                    <Show when={info().locked} fallback={<Trans>Lock thread</Trans>}>
                      <Trans>Unlock thread</Trans>
                    </Show>
                    <Symbol size={18}>{info().locked ? "lock_open" : "lock"}</Symbol>
                  </button>
                </Show>

                <Show
                  when={joined()}
                  fallback={
                    <Show when={!info().private}>
                      <button
                        class="item"
                        onClick={() =>
                          run(async () => {
                            await joinThread(token(), props.channel.id);
                            await refreshMembers(token(), props.channel.id);
                          })
                        }
                      >
                        <Trans>Join thread</Trans>
                        <Symbol size={18}>login</Symbol>
                      </button>
                    </Show>
                  }
                >
                  <button
                    class={info().private ? "item danger" : "item"}
                    onClick={() => {
                      if (info().private && confirm() !== "leave") return setConfirm("leave");
                      const id = props.channel.id;
                      if (info().private) {
                        // a private thread disappears once you leave: move away first
                        const back = parentHref();
                        setOpen(false);
                        props.onClosePanel?.();
                        if (!props.inPanel) navigate(back);
                        leaveThread(token(), id).catch((e) => alert((e as Error).message));
                        return;
                      }
                      run(async () => {
                        await leaveThread(token(), id);
                        await refreshMembers(token(), id);
                      });
                    }}
                  >
                    <Show when={confirm() === "leave"} fallback={<Trans>Leave thread</Trans>}>
                      <Trans>Click again to leave</Trans>
                    </Show>
                    <Symbol size={18}>logout</Symbol>
                  </button>
                </Show>

                <button
                  class="item danger"
                  onClick={() => {
                    if (confirm() !== "purge") return setConfirm("purge");
                    run(() => deleteMyThreadMessages(token(), props.channel.id));
                  }}
                >
                  <Show when={confirm() === "purge"} fallback={<Trans>Delete my messages</Trans>}>
                    <Trans>Click again to delete them all</Trans>
                  </Show>
                  <Symbol size={18}>delete_sweep</Symbol>
                </button>
                <Show when={mine() || mod()}>
                  <button
                    class="item danger"
                    onClick={() => {
                      if (confirm() !== "delete") return setConfirm("delete");
                      const back = parentHref();
                      const id = props.channel.id;
                      // move away first so nothing is showing the thread when it disappears
                      setOpen(false);
                      props.onClosePanel?.();
                      if (!props.inPanel) navigate(back);
                      deleteThread(token(), id).catch((e) => alert((e as Error).message));
                    }}
                  >
                    <Show when={confirm() === "delete"} fallback={<Trans>Delete thread</Trans>}>
                      <Trans>Click again to delete</Trans>
                    </Show>
                    <Symbol size={18}>delete</Symbol>
                  </button>
                </Show>
                <div class="sep" />
                <button
                  class="item"
                  onClick={() => {
                    navigator.clipboard.writeText(`${location.origin}${threadHref(props.channel, client())}`);
                    setOpen(false);
                  }}
                >
                  <Trans>Copy link</Trans>
                  <Symbol size={18}>link</Symbol>
                </button>
              </Match>
            </Switch>
            <Show when={error()}>
              <span class="error">{error()}</span>
            </Show>
          </div>
        </Pop>
      </Show>
    </>
  );
}

/**
 * A thread open beside its channel: its messages and a composer, with the
 * members and ⋯ menus. "Open in full view" moves it to the main pane.
 */
export function ThreadPanel(props: { thread: Channel; onClose: () => void }) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  let jumpToBottom: ((nearby?: string) => void) | undefined;
  useClearFailed(() => props.thread.id);
  return (
    <SidePanel>
      <div class="top">
        <Symbol size={20}>{threadInfo(props.thread)?.private ? "lock" : "forum"}</Symbol>
        <strong>{props.thread.name}</strong>
        <ThreadMembersButton channel={props.thread} />
        <ThreadMenuButton channel={props.thread} inPanel onClosePanel={props.onClose} />
        <span style={{ display: "inline-flex" }} use:floating={{ tooltip: { placement: "bottom", content: t`Open in full view` } }}>
          <HeaderBtn
            aria-label={t`Open in full view`}
            onClick={() => {
              props.onClose();
              navigate(threadHref(props.thread, client()));
            }}
          >
            <Symbol>open_in_full</Symbol>
          </HeaderBtn>
        </span>
        <span style={{ display: "inline-flex" }} use:floating={{ tooltip: { placement: "bottom", content: t`Close` } }}>
          <HeaderBtn aria-label={t`Close`} onClick={props.onClose}>
            <Symbol>close</Symbol>
          </HeaderBtn>
        </span>
      </div>
      <div class="join">
        <ThreadJoinButton channel={props.thread} />
      </div>
      <div class="msgs">
        <Messages
          channel={props.thread}
          lastReadId={() => undefined}
          pendingMessages={(p) => <DraftMessages channel={props.thread} tail={p.tail} sentIds={p.ids} />}
          typingIndicator={<TypingIndicator users={props.thread.typing} ownId={client().user!.id} />}
          highlightedMessageId={() => undefined}
          clearHighlightedMessage={() => {}}
          jumpToBottomRef={(ref) => (jumpToBottom = ref)}
        />
      </div>
      <MessageComposition channel={props.thread} onMessageSend={() => jumpToBottom?.()} />
    </SidePanel>
  );
}

const JoinPill = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    flexShrink: 0,
    height: "32px",
    padding: "0 12px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "13.5px",
    fontWeight: 700,
    color: "#fff",
    background: "#7C5CFF",
    _hover: { filter: "brightness(1.08)" },
    _disabled: { opacity: 0.6, cursor: "default" },
  },
});

const SidePanel = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    width: "420px",
    minWidth: 0,
    minHeight: 0,
    borderLeft: "1px solid var(--gangio-divider, color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent))",
    background: "var(--md-sys-color-surface-container-lowest, var(--md-sys-color-surface))",
    "& .top": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      height: "56px",
      padding: "0 8px 0 14px",
      flexShrink: 0,
      borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      color: "var(--md-sys-color-on-surface-variant)",
      "& strong": {
        flex: 1,
        minWidth: 0,
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
        fontSize: "15.5px",
        fontWeight: 800,
        color: "var(--md-sys-color-on-surface)",
      },
    },
    "& .join:not(:empty)": { display: "flex", justifyContent: "center", padding: "8px" },
    "& .msgs": { position: "relative", display: "flex", flexDirection: "column", flex: 1, minHeight: 0 },
    "@media (max-width: 1100px)": { position: "absolute", top: 0, right: 0, bottom: 0, zIndex: 20, width: "min(420px, 100%)" },
  },
});

const HeaderBtn = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    width: "36px",
    height: "36px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "none",
    transition: "background 0.12s, color 0.12s",
    _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-high)" },
    "&[data-on]": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-high)" },
    "&:has(.count)": { display: "inline-flex", gap: "2px", width: "auto", padding: "0 8px" },
    "& .count": { fontSize: "13px", fontWeight: 700 },
  },
});

const Crumb = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    minWidth: 0,
    fontSize: "16px",
    fontWeight: 700,
    color: "var(--md-sys-color-on-surface)",
    "& > svg, & > span:not(.name)": { flexShrink: 0, color: "var(--md-sys-color-on-surface-variant)" },
    "& .parent": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      padding: "2px 6px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      font: "inherit",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "none",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .name": { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  },
});

const Panel = styled("div", {
  base: {
    position: "fixed",
    zIndex: 100,
    display: "flex",
    flexDirection: "column",
    maxHeight: "min(640px, calc(100vh - 120px))",
    overflow: "hidden",
    borderRadius: "16px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 24px 60px -16px rgba(0, 0, 0, 0.65), inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)",
    animation: "gangioFadeUp 0.18s cubic-bezier(.22,1,.36,1)",
    "& .head": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "12px 14px",
      borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      "& strong": { fontSize: "17px", fontWeight: 800 },
      "& > svg": { color: "var(--md-sys-color-on-surface-variant)" },
    },
    "& .grow": { flex: 1 },
    "& .where": { display: "inline-flex", alignItems: "center", gap: "3px", fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
    "& .back": {
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      border: "none",
      borderRadius: "9px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "none",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .primary": {
      height: "36px",
      padding: "0 16px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      color: "#fff",
      background: "#7C5CFF",
      transition: "filter 0.15s",
      _hover: { filter: "brightness(1.08)" },
      _disabled: { opacity: 0.5, cursor: "default", filter: "none" },
    },
    "& .primary.wide": { width: "100%", height: "44px", borderRadius: "12px", marginTop: "4px" },
    "& .body": { display: "flex", flexDirection: "column", gap: "12px", minHeight: 0, padding: "14px" },
    "& .search": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      height: "44px",
      padding: "0 12px",
      borderRadius: "12px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-lowest, var(--md-sys-color-surface))",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
      "& input": { flex: 1, minWidth: 0, border: "none", outline: "none", font: "inherit", fontSize: "15px", color: "var(--md-sys-color-on-surface)", background: "none" },
      "&:focus-within": { boxShadow: "inset 0 0 0 1.5px #7C5CFF" },
    },
    "& .tabs": {
      position: "relative",
      display: "grid",
      gridTemplateColumns: "1fr 1fr",
      padding: "4px",
      borderRadius: "12px",
      background: "var(--md-sys-color-surface-container-high)",
      "& .pill": {
        position: "absolute",
        top: "4px",
        bottom: "4px",
        left: "4px",
        width: "calc(50% - 4px)",
        borderRadius: "9px",
        background: "var(--md-sys-color-surface-container-lowest, var(--md-sys-color-surface))",
        transition: "transform 0.25s cubic-bezier(.22,1,.36,1)",
      },
      "&[data-at=closed] .pill": { transform: "translateX(100%)" },
      "& button": {
        position: "relative",
        height: "36px",
        border: "none",
        cursor: "pointer",
        font: "inherit",
        fontSize: "14.5px",
        fontWeight: 700,
        color: "var(--md-sys-color-on-surface-variant)",
        background: "none",
      },
      "& button[data-on]": { color: "var(--md-sys-color-on-surface)" },
    },
    "& .list": { display: "flex", flexDirection: "column", gap: "2px", minHeight: "220px", overflowY: "auto", margin: "0 -6px", padding: "0 6px" },
    "& .group": { margin: "6px 8px 2px", fontSize: "12.5px", fontWeight: 700, color: "var(--md-sys-color-on-surface-variant)" },
    "& .row": {
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
      gap: "3px",
      padding: "9px 10px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "none",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
      "& .title": { display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "15px", fontWeight: 700 },
      "& .meta": { display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    },
    "& .empty": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: "6px",
      flex: 1,
      padding: "28px",
      textAlign: "center",
      "& .ico": {
        display: "grid",
        placeItems: "center",
        width: "56px",
        height: "56px",
        marginBottom: "4px",
        borderRadius: "50%",
        color: "var(--md-sys-color-on-surface-variant)",
        background: "var(--md-sys-color-surface-container-high)",
      },
      "& strong": { fontSize: "16px" },
      "& span:not(.ico)": { maxWidth: "300px", fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },
    },
    "& .form": { gap: "14px" },
    "& .big": {
      display: "grid",
      placeItems: "center",
      width: "64px",
      height: "64px",
      borderRadius: "50%",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .field": {
      display: "flex",
      flexDirection: "column",
      gap: "6px",
      "& > span": { fontSize: "14px", fontWeight: 700 },
      "& input, & textarea": {
        width: "100%",
        padding: "11px 12px",
        border: "none",
        borderRadius: "12px",
        outline: "none",
        resize: "none",
        font: "inherit",
        fontSize: "15px",
        color: "var(--md-sys-color-on-surface)",
        background: "var(--md-sys-color-surface-container-lowest, var(--md-sys-color-surface))",
        boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
        "&:focus": { boxShadow: "inset 0 0 0 1.5px #7C5CFF" },
      },
    },
    "& .error": { fontSize: "13px", fontWeight: 600, color: "#e5484d" },
    "& .tag": {
      padding: "1px 7px",
      borderRadius: "6px",
      fontSize: "11.5px",
      fontWeight: 700,
      color: "#7C5CFF",
      background: "color-mix(in srgb, #7C5CFF 16%, transparent)",
    },
    "& .primary.small": { height: "30px", padding: "0 12px", fontSize: "13px", borderRadius: "9px" },
    "& .ghost.wide": {
      width: "100%",
      height: "40px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      color: "#e5484d",
      background: "var(--md-sys-color-surface-container-high)",
      _hover: { background: "color-mix(in srgb, #e5484d 12%, transparent)" },
    },
    "& .list.short": { minHeight: 0, maxHeight: "320px" },
    "& .note": { padding: "18px 8px", textAlign: "center", fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .person": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      width: "100%",
      minHeight: "42px",
      padding: "6px 8px",
      border: "none",
      borderRadius: "10px",
      font: "inherit",
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "none",
      "& .who": { display: "inline-flex", alignItems: "center", gap: "6px", flex: 1, minWidth: 0, fontSize: "14.5px", fontWeight: 600 },
      "& > svg, & > span:last-child:not(.who)": { color: "var(--md-sys-color-on-surface-variant)" },
    },
    "& button.person": { cursor: "pointer", _hover: { background: "var(--md-sys-color-surface-container-high)" } },
    "& .x": {
      display: "grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "none",
      _hover: { color: "#e5484d", background: "color-mix(in srgb, #e5484d 12%, transparent)" },
    },
    "& .toggle": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "10px 12px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      _disabled: { cursor: "default" },
      "& .text": { display: "flex", flexDirection: "column", gap: "2px", flex: 1 },
      "& .text strong": { fontSize: "14px", fontWeight: 700 },
      "& .text span": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
      "& .switch": {
        position: "relative",
        flexShrink: 0,
        width: "40px",
        height: "24px",
        borderRadius: "12px",
        background: "var(--md-sys-color-outline-variant, #555)",
        transition: "background 0.15s",
        "& i": {
          position: "absolute",
          top: "3px",
          left: "3px",
          width: "18px",
          height: "18px",
          borderRadius: "50%",
          background: "#fff",
          transition: "transform 0.15s",
        },
      },
      "& .switch[data-on]": { background: "#7C5CFF", "& i": { transform: "translateX(16px)" } },
    },
    "& .item .lead": { display: "inline-flex", alignItems: "center", gap: "8px" },
    "& .menu": { display: "flex", flexDirection: "column", gap: "2px", padding: "6px" },
    "& .item": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      height: "40px",
      padding: "0 10px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14.5px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      background: "none",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
      "& svg": { color: "var(--md-sys-color-on-surface-variant)" },
    },
    "& .item.danger, & .item.danger svg": { color: "#e5484d" },
    "& .item.danger:hover": { background: "color-mix(in srgb, #e5484d 12%, transparent)" },
    "& .sep": { height: "1px", margin: "4px 6px", background: "color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)" },
    "& .rename": {
      display: "flex",
      gap: "6px",
      padding: "4px",
      "& input": {
        flex: 1,
        minWidth: 0,
        padding: "0 10px",
        border: "none",
        borderRadius: "10px",
        outline: "none",
        font: "inherit",
        fontSize: "14.5px",
        color: "var(--md-sys-color-on-surface)",
        background: "var(--md-sys-color-surface-container-lowest, var(--md-sys-color-surface))",
        boxShadow: "inset 0 0 0 1.5px #7C5CFF",
      },
    },
  },
});
