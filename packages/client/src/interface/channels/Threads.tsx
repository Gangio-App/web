import { For, Show, createMemo, createResource, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useNavigate } from "@solidjs/router";
import type { Channel } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  createThread,
  deleteThread,
  listThreads,
  threadInfo,
  threadsOf,
  updateThread,
} from "@revolt/common/lib/threads";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/** Asks the header to open the new-thread form (from the composer's + menu) */
export const NEW_THREAD_EVENT = "gangio:new-thread";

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
 * Threads button in a channel header: list, search and start threads
 */
export function ThreadsButton(props: { channel: Channel }) {
  const { t } = useLingui();
  const [open, setOpen] = createSignal(false);
  const [creating, setCreating] = createSignal(false);
  let btn!: HTMLButtonElement;

  // the parent when we're inside a thread
  const parent = () => {
    const info = threadInfo(props.channel);
    return info ? (props.channel.server?.channels.find((c) => c.id === info.parent) ?? props.channel) : props.channel;
  };

  onMount(() => {
    const go = () => {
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
          setCreating(false);
          setOpen((v) => !v);
        }}
      >
        <Symbol>forum</Symbol>
      </HeaderBtn>
      </span>
      <Show when={open()}>
        <Pop anchor={btn} width={560} onClose={() => setOpen(false)}>
          <Show
            when={creating()}
            fallback={<ThreadList parent={parent()} onCreate={() => setCreating(true)} onPick={() => setOpen(false)} />}
          >
            <NewThread parent={parent()} onBack={() => setCreating(false)} onDone={() => setOpen(false)} />
          </Show>
        </Pop>
      </Show>
    </>
  );
}

function ThreadList(props: { parent: Channel; onCreate: () => void; onPick: () => void }) {
  const { t } = useLingui();
  const token = useToken();
  const client = useClient();
  const navigate = useNavigate();
  const [query, setQuery] = createSignal("");
  const [tab, setTab] = createSignal<"active" | "closed">("active");
  const [stats] = createResource(
    () => props.parent.serverId,
    (server) => listThreads(token(), server).catch(() => []),
  );
  const stat = (id: string) => stats()?.find((s) => s.id === id);

  const threads = createMemo(() => {
    const q = query().trim().toLowerCase();
    return threadsOf(props.parent, true).filter(
      (c) => threadInfo(c)!.closed === (tab() === "closed") && (!q || (c.name ?? "").toLowerCase().includes(q)),
    );
  });
  const joined = () => threads().filter((c) => stat(c.id)?.joined);
  const others = () => threads().filter((c) => !stat(c.id)?.joined);

  const Row = (p: { c: Channel }) => {
    const info = () => threadInfo(p.c)!;
    const s = () => stat(p.c.id);
    return (
      <button
        class="row"
        onClick={() => {
          props.onPick();
          navigate(`/server/${p.c.serverId}/channel/${p.c.id}`);
        }}
      >
        <span class="title">{p.c.name}</span>
        <span class="meta">
          <Show when={info().locked}>
            <Symbol size={14}>lock</Symbol>
          </Show>
          <Show when={s()}>
            {s()!.count === 1 ? t`1 message` : t`${s()!.count} messages`}
            <span class="dot">·</span>
          </Show>
          {client().users.get(info().creator)?.displayName ?? ""}
          <span class="dot">·</span>
          {ago(p.c.lastMessageId ?? s()?.at)}
        </span>
      </button>
    );
  };

  return (
    <>
      <div class="head">
        <Symbol>forum</Symbol>
        <strong>
          <Trans>Threads</Trans>
        </strong>
        <span class="grow" />
        <Show when={props.parent.havePermission("SendMessage")}>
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
        <div class="list">
          <Show
            when={threads().length}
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
              <For each={joined()}>{(c) => <Row c={c} />}</For>
            </Show>
            <Show when={others().length}>
              <Show when={joined().length}>
                <div class="group">
                  <Trans>Other threads</Trans>
                </div>
              </Show>
              <For each={others()}>{(c) => <Row c={c} />}</For>
            </Show>
          </Show>
        </div>
      </div>
    </>
  );
}

function NewThread(props: { parent: Channel; onBack: () => void; onDone: () => void }) {
  const { t } = useLingui();
  const token = useToken();
  const client = useClient();
  const navigate = useNavigate();
  const [name, setName] = createSignal("");
  const [message, setMessage] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  let input!: HTMLInputElement;
  onMount(() => setTimeout(() => input?.focus(), 30));

  async function create() {
    if (!name().trim() || busy()) return;
    setBusy(true);
    setError();
    try {
      const { id } = await createThread(token(), props.parent.id, name().trim());
      const first = message().trim();
      if (first) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (client().api as any).post(`/channels/${id}/messages`, { content: first }).catch(() => {});
      }
      props.onDone();
      navigate(`/server/${props.parent.serverId}/channel/${id}`);
    } catch (e) {
      setError((e as Error).message);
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
          <Symbol size={30}>forum</Symbol>
        </span>
        <label class="field">
          <span>
            <Trans>Thread name</Trans>
          </span>
          <input
            ref={input}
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
        <Show when={error()}>
          <span class="error">{error()}</span>
        </Show>
        <button class="primary wide" disabled={!name().trim() || busy()} onClick={create}>
          <Show when={busy()} fallback={<Trans>Create thread</Trans>}>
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
  const parent = () => props.channel.server?.channels.find((c) => c.id === threadInfo(props.channel)?.parent);
  return (
    <Crumb>
      <button class="parent" onClick={() => parent() && navigate(`/server/${parent()!.serverId}/channel/${parent()!.id}`)}>
        <Symbol size={20}>grid_3x3</Symbol>
        {parent()?.name ?? "…"}
      </button>
      <Symbol size={18}>chevron_right</Symbol>
      <Symbol size={20}>forum</Symbol>
      <span class="name">{props.channel.name}</span>
      <Show when={threadInfo(props.channel)?.locked}>
        <Symbol size={16}>lock</Symbol>
      </Show>
    </Crumb>
  );
}

/**
 * ⋯ for a thread: rename, close, lock, delete, copy link
 */
export function ThreadMenuButton(props: { channel: Channel }) {
  const { t } = useLingui();
  const token = useToken();
  const client = useClient();
  const navigate = useNavigate();
  const [open, setOpen] = createSignal(false);
  const [editing, setEditing] = createSignal(false);
  const [confirmDelete, setConfirmDelete] = createSignal(false);
  const [error, setError] = createSignal<string>();
  let btn!: HTMLButtonElement;

  const info = () => threadInfo(props.channel)!;
  const mine = () => info().creator === client().user?.id;
  const mod = () => !!props.channel.server?.orPermission("ManageChannel", "ManageMessages");

  const run = async (patch: Parameters<typeof updateThread>[2]) => {
    setError();
    try {
      await updateThread(token(), props.channel.id, patch);
      setOpen(false);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <>
      <span style={{ display: "inline-flex" }} use:floating={{ tooltip: { placement: "bottom", content: t`Thread options` } }}>
      <HeaderBtn
        ref={btn}
        data-on={open() ? "" : undefined}
        aria-label={t`Thread options`}
        onClick={() => {
          setEditing(false);
          setConfirmDelete(false);
          setOpen((v) => !v);
        }}
      >
        <Symbol>more_horiz</Symbol>
      </HeaderBtn>
      </span>
      <Show when={open()}>
        <Pop anchor={btn} width={260} onClose={() => setOpen(false)}>
          <div class="menu">
            <Show
              when={!editing()}
              fallback={
                <form
                  class="rename"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = (e.currentTarget.elements.namedItem("name") as HTMLInputElement).value;
                    run({ name: v });
                  }}
                >
                  <input name="name" maxLength={100} value={props.channel.name ?? ""} autofocus />
                  <button class="primary" type="submit">
                    <Trans>Save</Trans>
                  </button>
                </form>
              }
            >
              <Show when={mine() || mod()}>
                <button class="item" onClick={() => setEditing(true)}>
                  <Trans>Edit thread</Trans>
                  <Symbol size={18}>edit</Symbol>
                </button>
                <button class="item" onClick={() => run({ closed: !info().closed })}>
                  <Show when={info().closed} fallback={<Trans>Close thread</Trans>}>
                    <Trans>Reopen thread</Trans>
                  </Show>
                  <Symbol size={18}>{info().closed ? "unarchive" : "archive"}</Symbol>
                </button>
              </Show>
              <Show when={mod()}>
                <button class="item" onClick={() => run({ locked: !info().locked })}>
                  <Show when={info().locked} fallback={<Trans>Lock thread</Trans>}>
                    <Trans>Unlock thread</Trans>
                  </Show>
                  <Symbol size={18}>{info().locked ? "lock_open" : "lock"}</Symbol>
                </button>
              </Show>
              <Show when={mine() || mod()}>
                <button
                  class="item danger"
                  onClick={async () => {
                    if (!confirmDelete()) return setConfirmDelete(true);
                    setError();
                    const parent = info().parent;
                    try {
                      await deleteThread(token(), props.channel.id);
                      setOpen(false);
                      navigate(`/server/${props.channel.serverId}/channel/${parent}`);
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  <Show when={confirmDelete()} fallback={<Trans>Delete thread</Trans>}>
                    <Trans>Click again to delete</Trans>
                  </Show>
                  <Symbol size={18}>delete</Symbol>
                </button>
              </Show>
              <div class="sep" />
              <button
                class="item"
                onClick={() => {
                  navigator.clipboard.writeText(`${location.origin}/server/${props.channel.serverId}/channel/${props.channel.id}`);
                  setOpen(false);
                }}
              >
                <Trans>Copy link</Trans>
                <Symbol size={18}>link</Symbol>
              </button>
            </Show>
            <Show when={error()}>
              <span class="error">{error()}</span>
            </Show>
          </div>
        </Pop>
      </Show>
    </>
  );
}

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
      "& .title": { fontSize: "15px", fontWeight: 700 },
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
