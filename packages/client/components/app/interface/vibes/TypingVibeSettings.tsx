import { For, Show, createEffect, createResource, createSignal, on, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";

import { SaveBar } from "@revolt/app/interface/settings/SaveBar";
import { useClient } from "@revolt/client";
import {
  ANIMATIONS,
  EMOJI_IDEAS,
  TEXT_IDEAS,
  Vibe,
  VibeEmoji,
  fetchMyVibe,
  rememberVibe,
  saveVibe,
} from "@revolt/common/lib/vibes";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { VibeEmojiView, VibeEmojis, VibeText } from "./VibeEmojis";

const BLANK: Vibe = { emojis: [{ u: "✨" }, { u: "💖" }, { u: "🌸" }], animation: "bounce", text: "is typing…" };

/**
 * Profile → Typing Vibe: three emojis, an animation and a line (picked from a
 * list) that others see while you type.
 */
export function TypingVibeSettings() {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const navigate = useNavigate();
  const modals = useModals();
  const token = () => state.auth.getSession()?.token;

  const [mine, { refetch }] = createResource(() => fetchMyVibe(token()).catch(() => null));
  const [draft, setDraft] = createSignal<Vibe>(BLANK);
  const [slot, setSlot] = createSignal(0);
  const [source, setSource] = createSignal<"emoji" | "server">("emoji");
  const [textOpen, setTextOpen] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [failed, setFailed] = createSignal(false);

  const saved = () => mine()?.vibe ?? null;
  const reset = () => {
    const v = saved();
    setDraft(v ? { ...v, emojis: [...v.emojis] } : BLANK);
    setFailed(false);
  };
  createEffect(on(() => mine(), reset));

  const unlocked = (a: string) =>
    mine()?.animations.includes(a) ?? (a === "none" || a === "bounce" || a === "pulse");
  const name = () => client().user?.displayName ?? client().user?.username ?? "";
  const changed = () => JSON.stringify(draft()) !== JSON.stringify(saved() ?? BLANK);
  const serverEmojis = () => client().emojis.toList().slice(0, 300);

  const animationLabel = (a: string) => {
    switch (a) {
      case "none":
        return t`None`;
      case "bounce":
        return t`Bounce`;
      case "pulse":
        return t`Pulse`;
      case "float":
        return t`Float`;
      case "spin":
        return t`Spin`;
      case "shake":
        return t`Shake`;
      case "wave":
        return t`Wave`;
      case "rainbow":
        return t`Prism`;
      case "pop":
        return t`Pop`;
      default:
        return a;
    }
  };

  function setEmoji(e: VibeEmoji) {
    setDraft((d) => {
      const emojis = [...d.emojis];
      emojis[slot()] = e;
      return { ...d, emojis: emojis.filter(Boolean) };
    });
    setSlot((s) => Math.min(s + 1, 2));
  }

  function surprise() {
    const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
    const anims = ANIMATIONS.filter((a) => a !== "none" && unlocked(a));
    setDraft({
      emojis: [0, 1, 2].map(() => ({ u: pick(EMOJI_IDEAS) })),
      animation: anims.length ? pick(anims) : "none",
      text: pick(TEXT_IDEAS),
    });
  }

  async function save(vibe: Vibe | null) {
    setBusy(true);
    setFailed(false);
    try {
      const next = await saveVibe(token(), vibe);
      rememberVibe(client().user!.id, next);
      await refetch();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  // close the text dropdown on outside click
  let textBox: HTMLDivElement | undefined;
  const onDown = (e: MouseEvent) => {
    if (textBox && !textBox.contains(e.target as Node)) setTextOpen(false);
  };
  document.addEventListener("mousedown", onDown);
  onCleanup(() => document.removeEventListener("mousedown", onDown));

  return (
    <Page>
      {/* Preview, as people see it above the message box */}
      <Preview>
        <div class="typing">
          <VibeEmojis vibe={draft()} size={18} />
          <span>
            <strong>{name()}</strong> <VibeText vibe={draft()} />
          </span>
        </div>
        <div class="box">
          <Trans>Message #general</Trans>
        </div>
        <div class="tools">
          <button type="button" onClick={surprise}>
            <Symbol size={16} fill>
              casino
            </Symbol>
            <Trans>Surprise me</Trans>
          </button>
          <Show when={saved()}>
            <button type="button" disabled={busy()} onClick={() => void save(null)}>
              <Symbol size={16}>block</Symbol>
              <Trans>Turn off</Trans>
            </button>
          </Show>
        </div>
      </Preview>

      <Section>
        <h4>
          <Trans>Emojis</Trans>
        </h4>
        <div class="slots">
          <For each={[0, 1, 2]}>
            {(i) => (
              <button
                type="button"
                class="slot"
                data-active={slot() === i ? "" : undefined}
                onClick={() => setSlot(i)}
                aria-label={t`Emoji ${i + 1}`}
              >
                <Show when={draft().emojis[i]} fallback={<Symbol size={22}>add_reaction</Symbol>}>
                  {(e) => <VibeEmojiView emoji={e()} size={28} />}
                </Show>
              </button>
            )}
          </For>
        </div>
        <div class="picker">
          <div class="seg">
            <button type="button" data-on={source() === "emoji" ? "" : undefined} onClick={() => setSource("emoji")}>
              <Trans>Emoji</Trans>
            </button>
            <button type="button" data-on={source() === "server" ? "" : undefined} onClick={() => setSource("server")}>
              <Trans>Server emojis</Trans>
            </button>
          </div>
          <div class="grid">
            <Show
              when={source() === "server"}
              fallback={
                <For each={EMOJI_IDEAS}>
                  {(u) => (
                    <button type="button" onClick={() => setEmoji({ u })} aria-label={u}>
                      <VibeEmojiView emoji={{ u }} size={22} />
                    </button>
                  )}
                </For>
              }
            >
              <Show
                when={serverEmojis().length}
                fallback={
                  <p class="empty">
                    <Trans>Join a server with custom emojis to use them here.</Trans>
                  </p>
                }
              >
                <For each={serverEmojis()}>
                  {(e) => (
                    <button type="button" title={`:${e.name}:`} onClick={() => setEmoji({ c: e.id })}>
                      <VibeEmojiView emoji={{ c: e.id }} size={22} />
                    </button>
                  )}
                </For>
              </Show>
            </Show>
          </div>
        </div>
      </Section>

      <Section>
        <h4>
          <Trans>Text</Trans>
        </h4>
        <div class="select" ref={textBox}>
          <button
            type="button"
            class="current"
            data-open={textOpen() ? "" : undefined}
            onClick={() => setTextOpen((v) => !v)}
          >
            <VibeEmojis vibe={draft()} size={15} />
            <span class="line">
              <strong>{name()}</strong> <VibeText vibe={draft()} />
            </span>
            <Symbol size={20}>{textOpen() ? "expand_less" : "expand_more"}</Symbol>
          </button>
          <Show when={textOpen()}>
            <div class="menu">
              <For each={TEXT_IDEAS.includes(draft().text) ? TEXT_IDEAS : [draft().text, ...TEXT_IDEAS]}>
                {(text) => (
                  <button
                    type="button"
                    data-on={draft().text === text ? "" : undefined}
                    onClick={() => {
                      setDraft((d) => ({ ...d, text }));
                      setTextOpen(false);
                    }}
                  >
                    <VibeEmojis vibe={{ ...draft(), text }} size={14} />
                    <span class="line">
                      <strong>{name()}</strong> {text}
                    </span>
                    <Show when={draft().text === text}>
                      <Symbol size={18}>check</Symbol>
                    </Show>
                  </button>
                )}
              </For>
            </div>
          </Show>
        </div>
      </Section>

      <Section>
        <h4>
          <Trans>Animation</Trans>
        </h4>
        <div class="anims">
          <For each={ANIMATIONS}>
            {(a) => (
              <button
                type="button"
                class="anim"
                data-on={draft().animation === a ? "" : undefined}
                data-locked={unlocked(a) ? undefined : ""}
                onClick={() => {
                  if (unlocked(a)) setDraft((d) => ({ ...d, animation: a }));
                  else {
                    modals.closeAll();
                    navigate("/shop?tab=vibes");
                  }
                }}
              >
                <VibeEmojis vibe={{ ...draft(), animation: a, text: "" }} size={16} />
                <span>
                  <Show when={!unlocked(a)}>
                    <Symbol size={13} fill>
                      lock
                    </Symbol>
                  </Show>
                  {animationLabel(a)}
                </span>
              </button>
            )}
          </For>
        </div>
        <p class="hint">
          <Trans>Locked animations come with vibe packs in the Gang Shop.</Trans>
        </p>
      </Section>

      <Show when={changed() && draft().emojis.length}>
        <SaveBar>
          <span>
            <Show when={failed()} fallback={<Trans>Careful, you have unsaved changes!</Trans>}>
              <span class="err">
                <Trans>Couldn't save your changes. Try again.</Trans>
              </span>
            </Show>
          </span>
          <button type="button" class="reset" disabled={busy()} onClick={reset}>
            <Trans>Reset</Trans>
          </button>
          <button type="button" class="save" disabled={busy()} onClick={() => void save(draft())}>
            <Trans>Save changes</Trans>
          </button>
        </SaveBar>
      </Show>
    </Page>
  );
}

const Page = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "16px" },
});

const Preview = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "16px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container-low)",
    border: "1px solid color-mix(in srgb, var(--md-sys-color-outline) 25%, transparent)",
    "& .typing": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .typing strong": { color: "var(--md-sys-color-on-surface)" },
    "& .box": {
      padding: "10px 14px",
      borderRadius: "12px",
      fontSize: "14px",
      color: "var(--md-sys-color-outline)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .tools": { display: "flex", gap: "6px", marginTop: "2px" },
    "& .tools button": {
      all: "unset",
      cursor: "pointer",
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "6px 12px",
      borderRadius: "10px",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .tools button:disabled": { opacity: 0.5, cursor: "default" },
  },
});

const Section = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& h4": {
      margin: 0,
      fontSize: "12.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .slots": { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px" },
    "& .slot": {
      all: "unset",
      cursor: "pointer",
      height: "60px",
      display: "grid",
      placeItems: "center",
      borderRadius: "14px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container)",
      border: "2px solid transparent",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .slot[data-active]": { borderColor: "var(--md-sys-color-primary)" },
    "& .picker": { padding: "8px", borderRadius: "14px", background: "var(--md-sys-color-surface-container)" },
    "& .seg": { display: "flex", gap: "4px", marginBottom: "6px" },
    "& .seg button": {
      all: "unset",
      cursor: "pointer",
      padding: "5px 11px",
      borderRadius: "9px",
      fontSize: "12.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .seg button[data-on]": {
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .grid": {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fill, minmax(36px, 1fr))",
      gap: "2px",
      maxHeight: "152px",
      overflowY: "auto",
    },
    "& .grid button": {
      all: "unset",
      cursor: "pointer",
      height: "36px",
      display: "grid",
      placeItems: "center",
      borderRadius: "9px",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .empty": { gridColumn: "1 / -1", margin: "8px", color: "var(--md-sys-color-on-surface-variant)" },

    "& .select": { position: "relative" },
    "& .current, & .menu button": {
      all: "unset",
      boxSizing: "border-box",
      cursor: "pointer",
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "11px 14px",
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .current": {
      borderRadius: "12px",
      background: "var(--md-sys-color-surface-container)",
      border: "1.5px solid transparent",
    },
    "& .current[data-open]": { borderColor: "var(--md-sys-color-primary)" },
    "& .line": { flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
    "& .line strong": { color: "var(--md-sys-color-on-surface)" },
    "& .menu": {
      position: "absolute",
      zIndex: 5,
      top: "calc(100% + 6px)",
      left: 0,
      right: 0,
      maxHeight: "280px",
      overflowY: "auto",
      padding: "4px",
      borderRadius: "12px",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "0 14px 36px -10px rgba(0, 0, 0, 0.55)",
      animation: "gangioFadeUp 0.16s ease-out",
    },
    "& .menu button": { borderRadius: "9px", padding: "9px 12px" },
    "& .menu button:hover": { background: "var(--md-sys-color-surface-container-highest)" },
    "& .menu button[data-on]": { color: "var(--md-sys-color-on-surface)" },

    "& .anims": { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))", gap: "6px" },
    "& .anim": {
      all: "unset",
      cursor: "pointer",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "6px",
      padding: "10px 6px",
      borderRadius: "12px",
      fontSize: "12.5px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container)",
      border: "1.5px solid transparent",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .anim span": { display: "inline-flex", alignItems: "center", gap: "3px" },
    "& .anim[data-on]": { borderColor: "var(--md-sys-color-primary)" },
    "& .anim[data-locked]": { color: "var(--md-sys-color-on-surface-variant)" },
    "& .anim[data-locked] > span:first-child": { opacity: 0.45 },
    "& .hint": { margin: 0, fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});
