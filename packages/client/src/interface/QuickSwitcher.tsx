import { matchesKeybind } from "@revolt/common/lib/keybinds";
import { isThread } from "@revolt/common/lib/threads";
import { For, Show, createEffect, createMemo, createSignal, on, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Channel, Server, User } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { paramsFromPathname, useLocation, useNavigate } from "@revolt/routing";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

const RECENT_KEY = "gangio:recent-channels";
const RECENT_MAX = 20;

type Kind = "channel" | "voice" | "dm" | "user" | "server";
type Item = {
  key: string;
  kind: Kind;
  name: string;
  /** Small text after the name: @username, category */
  sub?: string;
  /** On the right: the server it belongs to */
  where?: string;
  icon?: string;
  unread?: boolean;
  mentions?: number;
  go: () => void | Promise<void>;
};

const readRecent = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
  } catch {
    return [];
  }
};

/** How well a name matches: start > word start > anywhere > letters in order */
function score(name: string, q: string) {
  if (!q) return 1;
  const n = name.toLowerCase();
  if (n === q) return 100;
  if (n.startsWith(q)) return 80;
  if (n.split(/[\s\-_.]+/).some((w) => w.startsWith(q))) return 60;
  if (n.includes(q)) return 40;
  let i = 0;
  for (const ch of n) if (ch === q[i]) i++;
  return i === q.length ? 10 : 0;
}

/**
 * Ctrl+K: jump to any channel, conversation, person or server by typing.
 * Remembers the channels you visit so the last ones are one keypress away.
 */
export function QuickSwitcher() {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = createSignal(false);
  const [query, setQuery] = createSignal("");
  const [index, setIndex] = createSignal(0);
  const [recent, setRecent] = createSignal(readRecent());
  let input!: HTMLInputElement;
  let list!: HTMLDivElement;

  // remember where we've been
  createEffect(
    on(
      () => location.pathname,
      (path) => {
        const id = paramsFromPathname(path).channelId;
        if (!id) return;
        const next = [id, ...recent().filter((x) => x !== id)].slice(0, RECENT_MAX);
        setRecent(next);
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      },
    ),
  );

  function onKey(e: KeyboardEvent) {
    if (matchesKeybind(e, "quick_switcher")) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(!open());
    }
  }
  onMount(() => window.addEventListener("keydown", onKey, true));
  onCleanup(() => window.removeEventListener("keydown", onKey, true));
  // the search bar in the home sidebar opens us too
  const openEvent = () => setOpen(true);
  onMount(() => window.addEventListener("gangio:quick-switcher", openEvent));
  onCleanup(() => window.removeEventListener("gangio:quick-switcher", openEvent));

  createEffect(
    on(open, (o) => {
      if (!o) return;
      setQuery("");
      setIndex(0);
      queueMicrotask(() => input?.focus());
    }),
  );

  const categoryOf = (c: Channel) => c.server?.categories?.find((cat) => cat.channels.includes(c.id))?.title;
  const isVoice = (c: Channel) => c.type === ("VoiceChannel" as Channel["type"]) || (!!c.server && c.isVoice);

  const channelItem = (c: Channel): Item | undefined => {
    if (c.type === "DirectMessage" || c.type === "Group" || c.type === "SavedMessages") {
      const user = c.recipient;
      return {
        key: c.id,
        kind: "dm",
        name: c.type === "SavedMessages" ? t`Personal notes` : c.type === "Group" ? c.name : (user?.displayName ?? c.displayName ?? "…"),
        sub: c.type === "DirectMessage" && user ? `@${user.username}` : undefined,
        icon: c.type === "SavedMessages" ? undefined : c.animatedIconURL,
        unread: c.unread,
        mentions: c.mentions?.size,
        go: () => navigate(`/channel/${c.id}`),
      };
    }
    if (!c.server) return;
    return {
      key: c.id,
      kind: isVoice(c) ? "voice" : "channel",
      name: c.name,
      sub: categoryOf(c),
      where: c.server.name,
      icon: c.server.animatedIconURL,
      unread: c.unread,
      mentions: c.mentions?.size,
      go: () => navigate(`/server/${c.server!.id}/channel/${c.id}`),
    };
  };

  const userItem = (u: User): Item => ({
    key: `u:${u.id}`,
    kind: "user",
    name: u.displayName,
    sub: `@${u.username}`,
    icon: u.animatedAvatarURL,
    go: async () => {
      const dm = await u.openDM();
      navigate(`/channel/${dm.id}`);
    },
  });

  const serverItem = (s: Server): Item => ({
    key: `s:${s.id}`,
    kind: "server",
    name: s.name,
    icon: s.animatedIconURL,
    unread: s.unread,
    mentions: s.mentions.length,
    go: () => navigate(`/server/${s.id}`),
  });

  const results = createMemo<Item[]>(() => {
    if (!open()) return [];
    const c = client();
    const raw = query().trim();
    const prefix = /^[@#!*]/.test(raw) ? raw[0] : "";
    const q = (prefix ? raw.slice(1) : raw).trim().toLowerCase();
    const here = paramsFromPathname(location.pathname).channelId;

    if (!raw) {
      return recent()
        .filter((id) => id !== here)
        .map((id) => c.channels.get(id))
        .filter((x): x is Channel => !!x)
        .map(channelItem)
        .filter((x): x is Item => !!x)
        .slice(0, 10);
    }

    const rank = (id: string) => {
      const i = recent().indexOf(id);
      return i === -1 ? 0 : (RECENT_MAX - i) / 4;
    };
    const out: { item: Item; s: number }[] = [];
    const add = (item: Item | undefined, name: string, id: string, extra = 0) => {
      if (!item) return;
      const s = Math.max(score(name, q), item.sub ? score(item.sub.replace(/^@/, ""), q) * 0.8 : 0);
      if (s > 0) out.push({ item, s: s + rank(id) + extra });
    };

    if (!prefix || prefix === "#" || prefix === "!") {
      for (const ch of c.channels.toList()) {
        if (!ch.server) continue;
        const voice = isVoice(ch);
        if (prefix === "#" && voice) continue;
        if (prefix === "!" && !voice) continue;
        add(channelItem(ch), ch.name ?? "", ch.id);
      }
    }
    if (!prefix || prefix === "@") {
      const seen = new Set<string>();
      for (const ch of c.channels.toList()) {
        if (ch.type === "DirectMessage" && ch.recipient) {
          seen.add(ch.recipient.id);
          add(channelItem(ch), ch.recipient.displayName, ch.id, 5);
        } else if (!prefix && ((ch.type === "Group" && !isThread(ch)) || ch.type === "SavedMessages")) {
          add(channelItem(ch), ch.type === "SavedMessages" ? t`Personal notes` : ch.name, ch.id);
        }
      }
      for (const u of c.users.toList()) {
        if (seen.has(u.id) || u.id === c.user?.id) continue;
        // friends first, then anyone we've come across
        add(userItem(u), u.displayName, u.id, u.relationship === "Friend" ? 4 : 0);
      }
    }
    if (!prefix || prefix === "*") {
      for (const s of c.servers.toList()) add(serverItem(s), s.name, s.id, 2);
    }

    return out
      .sort((a, b) => b.s - a.s)
      .slice(0, 40)
      .map((x) => x.item);
  });

  createEffect(on(results, () => setIndex(0)));

  function pick(item?: Item) {
    if (!item) return;
    setOpen(false);
    void item.go();
  }

  function onInputKey(e: KeyboardEvent) {
    const n = results().length;
    if (e.key === "ArrowDown" || (e.key === "Tab" && !e.shiftKey)) {
      e.preventDefault();
      if (n) setIndex((index() + 1) % n);
    } else if (e.key === "ArrowUp" || (e.key === "Tab" && e.shiftKey)) {
      e.preventDefault();
      if (n) setIndex((index() - 1 + n) % n);
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(results()[index()]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  }

  // keep the chosen row in view
  createEffect(
    on(index, (i) => {
      list?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: "nearest" });
    }),
  );

  const kindIcon = (k: Kind) => (k === "voice" ? "volume_up" : k === "channel" ? "tag" : k === "server" ? "dns" : "alternate_email");

  return (
    <Show when={open()}>
      <Portal>
        <Overlay onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <Panel role="dialog" aria-label={t`Quick switcher`}>
            <input
              ref={input}
              class="search"
              placeholder={t`Search for channels, people, or servers`}
              value={query()}
              onInput={(e) => setQuery(e.currentTarget.value)}
              onKeyDown={onInputKey}
              spellcheck={false}
              autocomplete="off"
            />
            <Show when={!query().trim() && results().length}>
              <span class="label">
                <Trans>Previous channels</Trans>
              </span>
            </Show>
            <div class="list" ref={list}>
              <For
                each={results()}
                fallback={
                  <div class="empty">
                    <Show when={query().trim()} fallback={<Trans>Channels you visit will show up here.</Trans>}>
                      <Trans>Nothing found. Try another name.</Trans>
                    </Show>
                  </div>
                }
              >
                {(item, i) => (
                  <button
                    type="button"
                    class="row"
                    data-i={i()}
                    data-on={index() === i() ? "" : undefined}
                    data-unread={item.unread ? "" : undefined}
                    onMouseMove={() => setIndex(i())}
                    onClick={() => pick(item)}
                  >
                    <span class="icon" data-kind={item.kind}>
                      <Show
                        when={item.icon}
                        fallback={
                          <span class="letter">
                            {item.kind === "dm" && !item.sub ? <Symbol size={18}>edit_note</Symbol> : item.name.slice(0, 1).toUpperCase()}
                          </span>
                        }
                      >
                        <img src={item.icon} alt="" />
                      </Show>
                      <Show when={item.kind === "channel" || item.kind === "voice"}>
                        <span class="badge">
                          <Symbol size={11}>{kindIcon(item.kind)}</Symbol>
                        </span>
                      </Show>
                    </span>
                    <span class="name">{item.name}</span>
                    <Show when={item.sub}>
                      <span class="sub">{item.sub}</span>
                    </Show>
                    <span class="grow" />
                    <Show when={item.mentions}>
                      <span class="mentions">{item.mentions}</span>
                    </Show>
                    <Show when={item.where}>
                      <span class="where">{item.where}</span>
                    </Show>
                  </button>
                )}
              </For>
            </div>
            <div class="foot">
              <Trans>Start searches with</Trans>
              <kbd>@</kbd>
              <kbd>#</kbd>
              <kbd>!</kbd>
              <kbd>*</kbd>
              <Trans>to narrow down results.</Trans>
              <span class="grow" />
              <kbd>↑</kbd>
              <kbd>↓</kbd>
              <kbd>↵</kbd>
            </div>
          </Panel>
        </Overlay>
      </Portal>
    </Show>
  );
}

const Overlay = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 1500,
    display: "flex",
    justifyContent: "center",
    alignItems: "flex-start",
    paddingTop: "14vh",
    background: "rgba(0, 0, 0, 0.55)",
    animation: "gangioFade 0.15s ease",
  },
});

const Panel = styled("div", {
  base: {
    width: "min(760px, calc(100vw - 32px))",
    maxHeight: "68vh",
    display: "flex",
    flexDirection: "column",
    padding: "16px",
    borderRadius: "18px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 24px 60px -20px rgba(0, 0, 0, 0.7), inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
    animation: "gangioPopIn 0.22s cubic-bezier(.34,1.56,.64,1)",

    "& .search": {
      height: "56px",
      padding: "0 20px",
      border: "none",
      outline: "none",
      borderRadius: "12px",
      font: "inherit",
      fontSize: "18px",
      color: "inherit",
      background: "var(--md-sys-color-surface-container-lowest)",
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)",
      "&::placeholder": { color: "var(--md-sys-color-on-surface-variant)" },
    },
    "& .label": {
      margin: "16px 6px 6px",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .list": {
      flex: 1,
      minHeight: 0,
      overflowY: "auto",
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      marginTop: "8px",
    },
    "& .row": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      minHeight: "48px",
      padding: "6px 10px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      textAlign: "left",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
    },
    "& .row[data-on]": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
    "& .row[data-unread] .name": { color: "var(--md-sys-color-on-surface)" },
    "& .icon": { position: "relative", flexShrink: 0, width: "32px", height: "32px" },
    "& .icon img, & .icon .letter": {
      width: "100%",
      height: "100%",
      borderRadius: "50%",
      objectFit: "cover",
    },
    "& .icon[data-kind=server] img, & .icon[data-kind=server] .letter, & .icon[data-kind=channel] img, & .icon[data-kind=voice] img, & .icon[data-kind=channel] .letter, & .icon[data-kind=voice] .letter": {
      borderRadius: "10px",
    },
    "& .icon .letter": {
      display: "grid",
      placeItems: "center",
      fontWeight: 800,
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .badge": {
      position: "absolute",
      right: "-4px",
      bottom: "-4px",
      display: "grid",
      placeItems: "center",
      width: "18px",
      height: "18px",
      borderRadius: "50%",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "0 0 0 2px var(--md-sys-color-surface-container)",
    },
    "& .name": { fontSize: "15.5px", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 },
    "& .sub": { fontSize: "12.5px", fontWeight: 600, whiteSpace: "nowrap", color: "var(--md-sys-color-on-surface-variant)", textTransform: "uppercase", letterSpacing: "0.02em" },
    "& .grow": { flex: 1 },
    "& .where": { fontSize: "13px", fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "40%", color: "var(--md-sys-color-on-surface-variant)" },
    "& .mentions": {
      minWidth: "18px",
      height: "18px",
      padding: "0 5px",
      borderRadius: "999px",
      display: "grid",
      placeItems: "center",
      fontSize: "11px",
      fontWeight: 800,
      color: "#fff",
      background: "#e5484d",
    },
    "& .empty": { padding: "24px 8px", textAlign: "center", fontSize: "14px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .foot": {
      display: "flex",
      alignItems: "center",
      flexWrap: "wrap",
      gap: "5px",
      marginTop: "12px",
      padding: "0 6px",
      fontSize: "13px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& kbd": {
      minWidth: "22px",
      height: "22px",
      padding: "0 6px",
      display: "inline-grid",
      placeItems: "center",
      borderRadius: "6px",
      fontFamily: "inherit",
      fontSize: "12px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
  },
});
