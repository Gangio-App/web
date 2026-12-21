import { For, Show, createEffect, createSignal, on } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { Server } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { WelcomeScreen, perksFor, pickWelcomeRoles } from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { useNavigate } from "@revolt/routing";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/** New members see the welcome screen for this long after joining */
const WELCOME_WINDOW = 7 * 24 * 60 * 60 * 1000;
const seenKey = (server: string) => `gangio:welcome:${server}`;

/**
 * Welcome card: server header, description and suggested channels
 */
export function WelcomeCard(props: {
  server: Server;
  welcome: WelcomeScreen;
  onPick?: (channel: string) => void;
  onClose?: () => void;
}) {
  const channelName = (id: string) => props.server.channels.find((c) => c.id === id)?.name;
  const state = useState();
  const offered = () => (props.onPick ? (props.welcome.roles ?? []).filter((r) => props.server.roles.get(r.role)) : (props.welcome.roles ?? []));
  const has = (id: string) => props.server.member?.roles.includes(id) ?? false;
  const [mine, setMine] = createSignal<string[]>(offered().filter((r) => has(r.role)).map((r) => r.role));
  const [saving, setSaving] = createSignal(false);

  async function toggle(id: string) {
    if (!props.onPick || saving()) return;
    const before = mine();
    const next = before.includes(id) ? before.filter((r) => r !== id) : [...before, id];
    setMine(next);
    setSaving(true);
    try {
      await pickWelcomeRoles(state.auth.getSession()?.token, props.server.id, next);
    } catch {
      setMine(before);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <Show when={props.onClose}>
        <button class="close" aria-label="Close" onClick={() => props.onClose?.()}>
          <Symbol size={20}>close</Symbol>
        </button>
      </Show>
      <div class="hero" style={props.server.bannerURL ? { "--banner": `url('${props.server.bannerURL}')` } : undefined}>
        <Avatar size={64} shape="rounded-square" src={props.server.animatedIconURL ?? props.server.iconURL} fallback={props.server.name} />
      </div>
      <div class="body">
        <h2>
          <small>
            <Trans>Welcome to</Trans>
          </small>
          <span>{props.server.name}</span>
        </h2>
        <Show when={props.welcome.description}>
          <p class="desc">{props.welcome.description}</p>
        </Show>
        <Show when={offered().length}>
          <h3><Trans>Pick your roles</Trans></h3>
          <div class="chips">
            <For each={offered()}>
              {(item) => (
                <button
                  class="chip"
                  data-on={mine().includes(item.role) ? "" : undefined}
                  title={item.text}
                  onClick={() => toggle(item.role)}
                >
                  <span>{item.emoji}</span>
                  {props.server.roles.get(item.role)?.name ?? "…"}
                </button>
              )}
            </For>
          </div>
        </Show>
        <Show when={props.welcome.channels.length}>
          <h3><Trans>Here are some channels to start with</Trans></h3>
          <div class="list">
            <For each={props.welcome.channels}>
              {(item) => (
                <button class="item" onClick={() => props.onPick?.(item.channel)}>
                  <span class="emoji">{item.emoji || "💬"}</span>
                  <span class="text">
                    <strong>{item.text || channelName(item.channel)}</strong>
                    <small>
                      <Symbol size={14}>tag</Symbol>
                      {channelName(item.channel) ?? "…"}
                    </small>
                  </span>
                  <Symbol size={18}>chevron_right</Symbol>
                </button>
              )}
            </For>
          </div>
        </Show>
      </div>
    </Card>
  );
}

/**
 * Shows the welcome screen once to people who joined a server recently
 */
export function WelcomeGate(props: { server?: Server }) {
  const client = useClient();
  const navigate = useNavigate();
  const { t } = useLingui();
  const [open, setOpen] = createSignal<Server>();

  /** Should this person see the server's welcome screen? */
  const eligible = (server: Server) => {
    if (localStorage.getItem(seenKey(server.id))) return false;
    const me = client().user?.id;
    if (!me || server.ownerId === me) return false;
    const joined = server.member?.joinedAt?.getTime();
    return !!joined && Date.now() - joined < WELCOME_WINDOW;
  };

  // perksFor loads lazily, so watch both the server and its perks
  createEffect(
    on(
      () => {
        const s = props.server;
        return s && eligible(s) ? { s, welcome: perksFor(s.id)?.welcome } : undefined;
      },
      (v) => {
        if (v?.welcome?.enabled && open()?.id !== v.s.id) setOpen(v.s);
      },
    ),
  );

  function close() {
    const s = open();
    if (s) localStorage.setItem(seenKey(s.id), "1");
    setOpen();
  }

  return (
    <Show when={open()}>
      {(server) => (
        <Show when={perksFor(server().id)?.welcome}>
          {(welcome) => (
            <Portal mount={document.getElementById("floating")!}>
              <Scrim onClick={close} role="dialog" aria-label={t`Welcome`}>
                <div onClick={(e) => e.stopPropagation()}>
                  <WelcomeCard
                    server={server()}
                    welcome={welcome()}
                    onClose={close}
                    onPick={(id) => {
                      const channel = server().channels.find((c) => c.id === id);
                      close();
                      if (channel) navigate(channel.path);
                    }}
                  />
                </div>
              </Scrim>
            </Portal>
          )}
        </Show>
      )}
    </Show>
  );
}

const Scrim = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 100,
    display: "grid",
    placeItems: "center",
    padding: "24px",
    background: "rgba(0, 0, 0, 0.6)",
    animation: "gangioFadeUp 0.25s ease-out both",
  },
});

const Card = styled("div", {
  base: {
    position: "relative",
    width: "min(440px, 100%)",
    borderRadius: "22px",
    overflow: "hidden",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 24px 64px -16px rgba(0, 0, 0, 0.6)",
    "& .close": {
      position: "absolute",
      top: "10px",
      right: "10px",
      zIndex: 1,
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "#fff",
      background: "rgba(0, 0, 0, 0.35)",
      _hover: { background: "rgba(0, 0, 0, 0.5)" },
    },
    "& .hero": {
      "--banner": "linear-gradient(135deg, #065f46, #10b981 55%, #6ee7b7)",
      position: "relative",
      height: "96px",
      background: "var(--banner) center / cover no-repeat",
    },
    "& .hero > *": {
      position: "absolute",
      left: "20px",
      bottom: "-28px",
      borderRadius: "18px",
      boxShadow: "0 0 0 5px var(--md-sys-color-surface-container)",
    },
    "& .body": { display: "flex", flexDirection: "column", gap: "10px", padding: "40px 20px 20px" },
    "& h2": { margin: 0, fontSize: "20px", fontWeight: 800, lineHeight: 1.25 },
    "& h2 span": { color: "#34d399" },
    "& .desc": { margin: 0, fontSize: "14px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)", whiteSpace: "pre-wrap" },
    "& h3": {
      margin: "8px 0 0",
      fontSize: "11px",
      fontWeight: 800,
      textTransform: "uppercase",
      letterSpacing: "0.09em",
      color: "var(--md-sys-color-outline)",
    },
    "& .chips": { display: "flex", flexWrap: "wrap", gap: "6px" },
    "& .chip": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "6px 12px",
      border: "none",
      borderRadius: "999px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 600,
      color: "inherit",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1.5px transparent",
      transition: "background 0.15s, box-shadow 0.15s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
      "&[data-on]": { boxShadow: "inset 0 0 0 1.5px #10b981", background: "color-mix(in srgb, #10b981 16%, transparent)" },
    },
    "& .list": { display: "flex", flexDirection: "column", gap: "6px" },
    "& .item": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "10px 12px",
      border: "none",
      borderRadius: "14px",
      cursor: "pointer",
      font: "inherit",
      textAlign: "start",
      color: "inherit",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background 0.15s, transform 0.12s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)", transform: "translateX(2px)" },
    },
    "& .emoji": {
      display: "grid",
      placeItems: "center",
      width: "36px",
      height: "36px",
      flexShrink: 0,
      borderRadius: "12px",
      fontSize: "20px",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .text": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "1px" },
    "& .text strong": { fontSize: "14px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .text small": {
      display: "inline-flex",
      alignItems: "center",
      gap: "2px",
      fontSize: "12px",
      color: "var(--md-sys-color-outline)",
    },
  },
});
