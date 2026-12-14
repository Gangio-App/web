import { For, Show, createEffect, createResource, createSignal, on } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";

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
 * Settings → Typing Vibe: three emojis, an animation and a text that others
 * see while you type.
 */
export function TypingVibeSettings() {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const navigate = useNavigate();
  const modals = useModals();
  const token = () => state.auth.getSession()?.token;

  const [mine, { refetch }] = createResource(() => fetchMyVibe(token()));
  const [draft, setDraft] = createSignal<Vibe>(BLANK);
  const [slot, setSlot] = createSignal(0);
  const [source, setSource] = createSignal<"emoji" | "server">("emoji");
  const [busy, setBusy] = createSignal(false);
  const [note, setNote] = createSignal<{ text: string; error?: boolean }>();

  createEffect(on(() => mine(), (m) => m?.vibe && setDraft({ ...m.vibe, emojis: [...m.vibe.emojis] })));

  const unlocked = (a: string) => mine()?.animations.includes(a) ?? a === "none";
  const name = () => client().user?.displayName ?? client().user?.username ?? "you";
  const dirty = () => JSON.stringify(draft()) !== JSON.stringify(mine()?.vibe ?? null);
  const serverEmojis = () => client().emojis.toList().slice(0, 300);

  const animationLabel = (a: string) =>
    ({
      none: t`None`,
      bounce: t`Bounce`,
      pulse: t`Pulse`,
      float: t`Float`,
      spin: t`Spin`,
      shake: t`Shake`,
      wave: t`Wave`,
      rainbow: t`Prism`,
      pop: t`Pop`,
    })[a] ?? a;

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
    setNote(undefined);
    try {
      const saved = await saveVibe(token(), vibe);
      rememberVibe(client().user!.id, saved);
      await refetch();
      if (!vibe) setDraft(BLANK);
      setNote({ text: vibe ? t`Saved. People see this while you type.` : t`Back to the normal typing indicator.` });
    } catch (e) {
      setNote({ text: (e as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      {/* Preview, as people see it above the message box */}
      <Preview>
        <div class="chat">
          <div class="ghost" />
          <div class="ghost short" />
          <div class="typing">
            <VibeEmojis vibe={draft()} size={18} />
            <span>
              <strong>{name()}</strong> <VibeText vibe={draft()} />
            </span>
          </div>
          <div class="box">
            <Trans>Message #general</Trans>
          </div>
        </div>
      </Preview>

      <Section>
        <h3>
          <Trans>Emojis</Trans>
        </h3>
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
                  {(e) => <VibeEmojiView emoji={e()} size={30} />}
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
                      <VibeEmojiView emoji={{ u }} size={24} />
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
                      <VibeEmojiView emoji={{ c: e.id }} size={24} />
                    </button>
                  )}
                </For>
              </Show>
            </Show>
          </div>
        </div>
      </Section>

      <Section>
        <h3>
          <Trans>Animation</Trans>
        </h3>
        <div class="chips">
          <For each={ANIMATIONS}>
            {(a) => (
              <button
                type="button"
                class="chip"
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
                <Show when={!unlocked(a)}>
                  <Symbol size={14} fill>
                    lock
                  </Symbol>
                </Show>
                {animationLabel(a)}
              </button>
            )}
          </For>
        </div>
        <p class="hint">
          <Trans>Locked animations come with vibe packs in the Gang Shop.</Trans>
        </p>
      </Section>

      <Section>
        <h3>
          <Trans>Text</Trans>
        </h3>
        <input
          class="text"
          maxLength={28}
          value={draft().text}
          onInput={(e) => setDraft((d) => ({ ...d, text: e.currentTarget.value }))}
          placeholder={t`is typing…`}
        />
        <div class="chips">
          <For each={TEXT_IDEAS}>
            {(text) => (
              <button
                type="button"
                class="chip"
                data-on={draft().text === text ? "" : undefined}
                onClick={() => setDraft((d) => ({ ...d, text }))}
              >
                {text}
              </button>
            )}
          </For>
        </div>
      </Section>

      <Show when={note()}>
        <p class="note" data-error={note()!.error ? "" : undefined}>
          {note()!.text}
        </p>
      </Show>

      <Actions>
        <button type="button" class="ghost" onClick={surprise}>
          <Symbol size={18} fill>
            casino
          </Symbol>
          <Trans>Surprise me</Trans>
        </button>
        <button type="button" class="ghost" disabled={busy() || !mine()?.vibe} onClick={() => void save(null)}>
          <Symbol size={18}>block</Symbol>
          <Trans>Reset</Trans>
        </button>
        <button
          type="button"
          class="primary"
          disabled={busy() || !dirty() || !draft().emojis.length}
          onClick={() => void save(draft())}
        >
          <Trans>Save</Trans>
        </button>
      </Actions>
    </Page>
  );
}

const Page = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "22px",
    paddingBottom: "24px",
    "& .note": { margin: 0, fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
    "& .note[data-error]": { color: "var(--md-sys-color-error)" },
  },
});

const Preview = styled("div", {
  base: {
    padding: "22px",
    borderRadius: "20px",
    background: "var(--md-sys-color-surface-container-low)",
    border: "1px solid color-mix(in srgb, var(--md-sys-color-outline) 25%, transparent)",
    "& .chat": { display: "flex", flexDirection: "column", gap: "10px", maxWidth: "460px", margin: "0 auto" },
    "& .ghost": {
      height: "14px",
      width: "70%",
      borderRadius: "7px",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .ghost.short": { width: "45%" },
    "& .typing": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      marginTop: "8px",
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .typing strong": { color: "var(--md-sys-color-on-surface)" },
    "& .box": {
      padding: "10px 14px",
      borderRadius: "14px",
      fontSize: "14px",
      color: "var(--md-sys-color-outline)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
  },
});

const Section = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    "& h3": {
      margin: 0,
      fontSize: "12px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .slots": { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" },
    "& .slot": {
      all: "unset",
      cursor: "pointer",
      height: "72px",
      display: "grid",
      placeItems: "center",
      borderRadius: "16px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container)",
      border: "2px solid transparent",
      transition: "border-color 0.15s, background 0.15s",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .slot[data-active]": { borderColor: "var(--md-sys-color-primary)" },
    "& .picker": {
      padding: "10px",
      borderRadius: "16px",
      background: "var(--md-sys-color-surface-container)",
    },
    "& .seg": { display: "flex", gap: "4px", marginBottom: "8px" },
    "& .seg button": {
      all: "unset",
      cursor: "pointer",
      padding: "6px 12px",
      borderRadius: "10px",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .seg button[data-on]": {
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .grid": {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fill, minmax(40px, 1fr))",
      gap: "4px",
      maxHeight: "176px",
      overflowY: "auto",
    },
    "& .grid button": {
      all: "unset",
      cursor: "pointer",
      height: "40px",
      display: "grid",
      placeItems: "center",
      borderRadius: "10px",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .empty": { gridColumn: "1 / -1", margin: "8px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .chips": { display: "flex", flexWrap: "wrap", gap: "6px" },
    "& .chip": {
      all: "unset",
      cursor: "pointer",
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      padding: "7px 12px",
      borderRadius: "999px",
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      border: "1.5px solid transparent",
    },
    "& .chip[data-on]": {
      borderColor: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 16%, transparent)",
    },
    "& .chip[data-locked]": { color: "var(--md-sys-color-on-surface-variant)", opacity: 0.75 },
    "& .hint": { margin: 0, fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .text": {
      padding: "11px 14px",
      borderRadius: "12px",
      border: "1.5px solid color-mix(in srgb, var(--md-sys-color-outline) 40%, transparent)",
      background: "var(--md-sys-color-surface-container)",
      color: "var(--md-sys-color-on-surface)",
      font: "inherit",
      outline: "none",
      _focus: { borderColor: "var(--md-sys-color-primary)" },
    },
  },
});

const Actions = styled("div", {
  base: {
    display: "flex",
    gap: "8px",
    flexWrap: "wrap",
    "& button": {
      all: "unset",
      cursor: "pointer",
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "10px 16px",
      borderRadius: "12px",
      fontWeight: 700,
      fontSize: "14px",
    },
    "& button:disabled": { opacity: 0.5, cursor: "default" },
    "& .ghost": {
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .primary": {
      marginLeft: "auto",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
  },
});
