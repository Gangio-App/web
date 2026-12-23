import { For, Show, createEffect, createSignal, on, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { Server } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { WelcomeScreen, perksFor, pickWelcomeRoles, shouldWelcome } from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { useNavigate } from "@revolt/routing";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/** New members see the welcome screen for this long after joining */
const WELCOME_WINDOW = 7 * 24 * 60 * 60 * 1000;
const seenKey = (server: string) => `gangio:welcome:${server}`;

const [asked, openWelcome] = createSignal<Server>();
/** Open a server's welcome screen again, from the server menu */
export { openWelcome };

/**
 * Welcome card: server header, description, roles to pick and suggested channels
 */
export function WelcomeCard(props: {
  server: Server;
  welcome: WelcomeScreen;
  onPick?: (channel: string) => void;
  onClose?: () => void;
}) {
  const { t } = useLingui();
  const state = useState();
  const channelName = (id: string) => props.server.channels.find((c) => c.id === id)?.name;
  const offered = () =>
    props.onPick
      ? (props.welcome.roles ?? []).filter((r) => props.server.roles.get(r.role))
      : (props.welcome.roles ?? []);
  const has = (id: string) => props.server.member?.roles.includes(id) ?? false;
  const [mine, setMine] = createSignal<string[]>(offered().filter((r) => has(r.role)).map((r) => r.role));
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal(false);

  async function toggle(id: string) {
    if (!props.onPick || saving()) return;
    const before = mine();
    const next = before.includes(id) ? before.filter((r) => r !== id) : [...before, id];
    setMine(next);
    setSaving(true);
    setError(false);
    try {
      await pickWelcomeRoles(state.auth.getSession()?.token, props.server.id, next);
    } catch {
      setMine(before);
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <Show when={props.onClose}>
        <button type="button" class="x" aria-label={t`Close`} onClick={() => props.onClose?.()}>
          <Symbol size={20}>close</Symbol>
        </button>
      </Show>

      <div class="scroll">
        <div class="art" style={props.server.bannerURL ? { "background-image": `url('${props.server.bannerURL}')` } : undefined} />
        <div class="who">
          <Avatar
            size={72}
            shape="rounded-square"
            src={props.server.animatedIconURL ?? props.server.iconURL}
            fallback={props.server.name}
          />
        </div>
        <h2>
          <Trans>Welcome to {props.server.name}</Trans>
        </h2>
        <Show when={props.welcome.description}>
          <p class="desc">{props.welcome.description}</p>
        </Show>

        <Show when={offered().length}>
          <h3>
            <Trans>Pick your roles</Trans>
          </h3>
          <div class="roles">
            <For each={offered()}>
              {(item) => (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={mine().includes(item.role)}
                  class="tile"
                  onClick={() => toggle(item.role)}
                >
                  <span class="emoji">{item.emoji || "⭐"}</span>
                  <span class="text">
                    <strong>{props.server.roles.get(item.role)?.name ?? "…"}</strong>
                    <Show when={item.text}>
                      <small>{item.text}</small>
                    </Show>
                  </span>
                  <span class="box">
                    <Symbol size={16}>check</Symbol>
                  </span>
                </button>
              )}
            </For>
          </div>
          <Show when={error()}>
            <p class="err" role="alert">
              <Trans>Couldn't save your roles. Try again.</Trans>
            </p>
          </Show>
        </Show>

        <Show when={props.welcome.channels.length}>
          <h3>
            <Trans>Good places to start</Trans>
          </h3>
          <div class="list">
            <For each={props.welcome.channels}>
              {(item) => (
                <button type="button" class="tile" onClick={() => props.onPick?.(item.channel)}>
                  <span class="emoji">{item.emoji || "💬"}</span>
                  <span class="text">
                    <strong>{item.text || channelName(item.channel)}</strong>
                    <Show when={item.text}>
                      <small>#{channelName(item.channel) ?? "…"}</small>
                    </Show>
                  </span>
                  <Symbol size={20}>chevron_right</Symbol>
                </button>
              )}
            </For>
          </div>
        </Show>
      </div>

      <Show when={props.onClose}>
        <div class="foot">
          <span>
            <Trans>Right-click the server to see this again.</Trans>
          </span>
          <button type="button" class="go" onClick={() => props.onClose?.()}>
            <Trans>Start chatting</Trans>
          </button>
        </div>
      </Show>
    </Card>
  );
}

/**
 * Greets people who joined a server recently. Opens by itself once per server
 * and account: it counts as seen the moment it shows, however it is closed.
 */
export function WelcomeGate(props: { server?: Server }) {
  const client = useClient();
  const state = useState();
  const navigate = useNavigate();
  const { t } = useLingui();
  const [greeting, setGreeting] = createSignal<Server>();
  const open = () => asked() ?? greeting();
  const checking = new Set<string>();
  // cleared to show, but they had moved on to another server by then
  const waiting = new Set<string>();

  /** Could this person still be new here? */
  const eligible = (server: Server) => {
    if (localStorage.getItem(seenKey(server.id))) return false;
    const me = client().user?.id;
    if (!me || server.ownerId === me) return false;
    const joined = server.member?.joinedAt?.getTime();
    return !!joined && Date.now() - joined < WELCOME_WINDOW;
  };
  const hasSomething = (w: WelcomeScreen) => !!(w.description || w.channels.length || w.roles?.length);

  async function greet(server: Server) {
    if (checking.has(server.id)) return;
    checking.add(server.id);
    try {
      if (!waiting.has(server.id)) {
        const { show } = await shouldWelcome(state.auth.getSession()?.token, server.id);
        if (!show) return localStorage.setItem(seenKey(server.id), "1");
      }
      if (props.server?.id !== server.id) return void waiting.add(server.id);
      waiting.delete(server.id);
      localStorage.setItem(seenKey(server.id), "1");
      setGreeting(server);
    } catch {
      // can't tell right now: stay quiet, another visit will ask again
    } finally {
      checking.delete(server.id);
    }
  }

  // perksFor loads lazily, so watch both the server and its perks
  createEffect(
    on(
      () => {
        const s = props.server;
        return s && eligible(s) ? { s, welcome: perksFor(s.id)?.welcome } : undefined;
      },
      (v) => {
        if (v?.welcome?.enabled && hasSomething(v.welcome)) void greet(v.s);
      },
    ),
  );
  // it belongs to the server they were looking at
  createEffect(on(() => props.server?.id, () => setGreeting(), { defer: true }));

  function close() {
    openWelcome();
    setGreeting();
  }

  return (
    <Show when={open()} keyed>
      {(server) => (
        <Show when={perksFor(server.id)?.welcome}>
          {(welcome) => (
            <Portal mount={document.getElementById("floating")!}>
              <Window
                label={t`Welcome`}
                server={server}
                welcome={welcome()}
                onClose={close}
                onPick={(id) => {
                  const channel = server.channels.find((c) => c.id === id);
                  close();
                  if (channel) navigate(channel.path);
                }}
              />
            </Portal>
          )}
        </Show>
      )}
    </Show>
  );
}

function Window(props: {
  label: string;
  server: Server;
  welcome: WelcomeScreen;
  onClose: () => void;
  onPick: (channel: string) => void;
}) {
  onMount(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      props.onClose();
    };
    document.addEventListener("keydown", key, true);
    onCleanup(() => document.removeEventListener("keydown", key, true));
  });

  return (
    <Scrim
      onClick={(e) => e.target === e.currentTarget && props.onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={props.label}
    >
      <WelcomeCard server={props.server} welcome={props.welcome} onClose={props.onClose} onPick={props.onPick} />
    </Scrim>
  );
}

const Scrim = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 100,
    display: "grid",
    placeItems: "center",
    padding: "16px",
    background: "rgba(0, 0, 0, 0.6)",
    animation: "scrimFadeIn 0.12s ease-out both",
    "& > *": { animation: "gangioPopIn 0.28s cubic-bezier(.22, 1, .36, 1) both" },
    "@media (prefers-reduced-motion: reduce)": { "& > *": { animation: "none" } },
  },
});

const Card = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    width: "min(520px, 100%)",
    maxHeight: "calc(100dvh - 32px)",
    overflow: "hidden",
    borderRadius: "22px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow:
      "0 24px 64px -16px rgba(0, 0, 0, 0.6), 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    "& button": { border: "none", cursor: "pointer", font: "inherit", color: "inherit" },
    "& button:focus-visible": { outline: "2px solid #7C5CFF", outlineOffset: "2px" },
    "& .art": { height: "124px", margin: "0 -24px", background: "#30294e center / cover no-repeat" },
    "& .x": {
      position: "absolute",
      top: "12px",
      right: "12px",
      zIndex: 2,
      display: "grid",
      placeItems: "center",
      width: "34px",
      height: "34px",
      borderRadius: "10px",
      color: "#fff",
      background: "rgba(0, 0, 0, 0.5)",
      _hover: { background: "rgba(0, 0, 0, 0.7)" },
    },
    "& .scroll": {
      minHeight: 0,
      padding: "0 24px 22px",
      overflowY: "auto",
      scrollbarWidth: "thin",
      scrollbarColor: "var(--md-sys-color-outline-variant) transparent",
    },
    "& .who": { marginTop: "-36px", marginBottom: "12px", height: "72px" },
    "& h2": { margin: 0, fontSize: "24px", fontWeight: 800, lineHeight: 1.2, letterSpacing: "-0.01em", overflowWrap: "anywhere" },
    "& .desc": {
      margin: "8px 0 0",
      fontSize: "14.5px",
      lineHeight: 1.5,
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& h3": { margin: "22px 0 10px", fontSize: "15px", fontWeight: 800 },
    "& .err": { margin: "8px 0 0", fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-error)" },
    "& .roles": { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "8px" },
    "& .list": { display: "grid", gap: "8px" },
    "& .tile": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      minWidth: 0,
      minHeight: "56px",
      padding: "8px 12px",
      borderRadius: "14px",
      textAlign: "start",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background 0.12s, box-shadow 0.12s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .tile[aria-checked=true]": { boxShadow: "inset 0 0 0 2px #7C5CFF" },
    "& .emoji": { flexShrink: 0, width: "28px", fontSize: "22px", lineHeight: 1, textAlign: "center" },
    "& .text": { flex: 1, minWidth: 0, display: "grid", gap: "1px" },
    "& .text strong": { fontSize: "14px", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .text small": {
      fontSize: "12.5px",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .box": {
      display: "grid",
      placeItems: "center",
      flexShrink: 0,
      width: "22px",
      height: "22px",
      borderRadius: "7px",
      color: "transparent",
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-outline-variant)",
    },
    "& [aria-checked=true] .box": { color: "#fff", background: "#7C5CFF", boxShadow: "none" },
    "& .foot": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "16px",
      padding: "14px 24px",
      background: "var(--md-sys-color-surface-container-low)",
    },
    "& .foot span": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .go": {
      flexShrink: 0,
      height: "42px",
      padding: "0 20px",
      borderRadius: "12px",
      fontSize: "14px",
      fontWeight: 800,
      color: "#fff",
      background: "#7C5CFF",
      _hover: { filter: "brightness(1.08)" },
    },
  },
});
