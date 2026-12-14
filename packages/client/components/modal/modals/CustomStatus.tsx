import { For, Show, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { fetchStatusExpiry, frameFor, setStatusExpiry } from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { Avatar, Dialog, DialogProps, UserStatus } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

const MAX = 128;

/** Status text starts with an emoji? split it off so it gets its own button */
const LEADING_EMOJI = /^(\p{Extended_Pictographic}(️|‍\p{Extended_Pictographic}|\p{Emoji_Modifier})*)\s*/u;
function splitEmoji(text: string) {
  const m = text.match(LEADING_EMOJI);
  return m ? { emoji: m[1], text: text.slice(m[0].length) } : { emoji: "", text };
}

const EMOJI = [
  "😀", "😂", "🥲", "😎", "🤩", "🥳", "😴", "🤒", "😭", "😤", "🤬", "🫠",
  "😈", "💀", "👻", "🤖", "👾", "🎮", "🕹️", "🎧", "🎵", "🎬", "📺", "📚",
  "💻", "⌨️", "☕", "🍕", "🍔", "🍜", "🍺", "🏋️", "⚽", "🏀", "✈️", "🏝️",
  "🌙", "☀️", "🌧️", "❄️", "🔥", "⚡", "💤", "❤️", "💔", "✨", "🚀", "🏆",
];

type ClearAfter = "never" | "30m" | "1h" | "4h" | "today";

/** When a choice expires, from now */
function expiryOf(choice: ClearAfter): number | null {
  const now = Date.now();
  switch (choice) {
    case "30m":
      return now + 30 * 60e3;
    case "1h":
      return now + 60 * 60e3;
    case "4h":
      return now + 4 * 60 * 60e3;
    case "today": {
      const end = new Date();
      end.setHours(24, 0, 0, 0);
      return end.getTime();
    }
    default:
      return null;
  }
}

/**
 * Set your status: emoji, text and when it clears
 */
export function CustomStatusModal(props: DialogProps & Modals & { type: "custom_status" }) {
  const { t } = useLingui();
  const state = useState();
  const { showError } = useModals();
  const user = () => props.client.user!;
  const token = () => state.auth.getSession()?.token;

  // eslint-disable-next-line solid/reactivity
  const initial = splitEmoji(props.client.user?.status?.text ?? "");
  const [emoji, setEmoji] = createSignal(initial.emoji);
  const [text, setText] = createSignal(initial.text);
  const [clearAfter, setClearAfter] = createSignal<ClearAfter>("never");
  const [currentExpiry, setCurrentExpiry] = createSignal<number | null>(null);
  const [picker, setPicker] = createSignal(false);
  const [menu, setMenu] = createSignal(false);
  const [saving, setSaving] = createSignal(false);

  onMount(() => {
    fetchStatusExpiry(token())
      .then((r) => setCurrentExpiry(r.at))
      .catch(() => void 0);
  });

  const full = () => [emoji(), text().trim()].filter(Boolean).join(" ");

  const options: { value: ClearAfter; label: () => string }[] = [
    { value: "today", label: () => t`Today` },
    { value: "4h", label: () => t`4 hours` },
    { value: "1h", label: () => t`1 hour` },
    { value: "30m", label: () => t`30 minutes` },
    { value: "never", label: () => t`Don't clear` },
  ];

  const clearLabel = () => {
    const at = expiryOf(clearAfter());
    if (!at) {
      const existing = currentExpiry();
      if (existing && full() === (user().status?.text ?? "") && clearAfter() === "never") {
        const time = new Date(existing).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
        return t`Clears at ${time}`;
      }
      return t`Don't clear`;
    }
    const time = new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    return t`Clear at ${time}`;
  };

  async function save() {
    if (saving()) return;
    setSaving(true);
    try {
      const next = full();
      const prev = user().status?.text ?? "";
      if (next !== prev) {
        if (next) await user().edit({ status: { ...user().status, text: next } });
        else await user().edit({ remove: ["StatusText"] });
      }
      const at = next ? expiryOf(clearAfter()) : null;
      // keep an existing timer when only re-saving the same status with "don't clear" untouched
      if (at || !next || next !== prev) await setStatusExpiry(token(), at, next).catch(() => void 0);
      props.onClose();
    } catch (error) {
      showError(error);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0}>
      <Sheet
        onClick={() => {
          setPicker(false);
          setMenu(false);
        }}
      >
        <header>
          <h2>
            <Trans>Set your status</Trans>
          </h2>
          <button type="button" class="icon" aria-label={t`Close`} onClick={props.onClose}>
            <Symbol size={22}>close</Symbol>
          </button>
        </header>

        {/* live preview of how others see it */}
        <Preview>
          <div class="banner" />
          <div class="head">
            <div class="avatar">
              <Avatar
                size={72}
                src={user().animatedAvatarURL}
                fallback={user().username}
                frame={frameFor(user().id) ?? undefined}
                holepunch="bottom-right"
                overlay={<UserStatus.Graphic status={user().presence} userId={user()?.id} />}
              />
            </div>
            <div class="bubble" data-empty={full() ? undefined : ""}>
              <span>{full() || t`What are you up to?`}</span>
              <i class="dot a" />
              <i class="dot b" />
            </div>
          </div>
          <div class="who">
            <strong>{user().displayName ?? user().username}</strong>
            <span>
              {user().username}#{user().discriminator}
            </span>
          </div>
        </Preview>

        <label class="label" for="status-text">
          <Trans>Status</Trans>
        </label>
        <Field>
          <button
            type="button"
            class="emoji"
            aria-label={t`Pick an emoji`}
            onClick={(e) => {
              e.stopPropagation();
              setMenu(false);
              setPicker((v) => !v);
            }}
          >
            <Show when={emoji()} fallback={<Symbol size={22}>add_reaction</Symbol>}>
              <span>{emoji()}</span>
            </Show>
          </button>
          <input
            id="status-text"
            maxLength={MAX}
            autofocus
            placeholder={t`What are you up to?`}
            value={text()}
            onInput={(e) => setText(e.currentTarget.value)}
            onKeyDown={(e) => e.key === "Enter" && save()}
          />
          <Show when={text() || emoji()}>
            <button
              type="button"
              class="icon"
              aria-label={t`Clear`}
              onClick={() => {
                setText("");
                setEmoji("");
              }}
            >
              <Symbol size={18}>cancel</Symbol>
            </button>
          </Show>

          <Show when={picker()}>
            <Grid onClick={(e) => e.stopPropagation()}>
              <For each={EMOJI}>
                {(e) => (
                  <button
                    type="button"
                    data-on={emoji() === e ? "" : undefined}
                    onClick={() => {
                      setEmoji(e);
                      setPicker(false);
                    }}
                  >
                    {e}
                  </button>
                )}
              </For>
              <Show when={emoji()}>
                <button type="button" class="none" onClick={() => (setEmoji(""), setPicker(false))}>
                  <Trans>No emoji</Trans>
                </button>
              </Show>
            </Grid>
          </Show>
        </Field>
        <div class="count">
          {text().length}/{MAX}
        </div>

        <footer>
          <div class="clear">
            <button
              type="button"
              class="select"
              onClick={(e) => {
                e.stopPropagation();
                setPicker(false);
                setMenu((v) => !v);
              }}
            >
              {clearLabel()}
              <Symbol size={20}>expand_more</Symbol>
            </button>
            <Show when={menu()}>
              <Menu onClick={(e) => e.stopPropagation()}>
                <small>
                  <Trans>Clear after</Trans>
                </small>
                <For each={options}>
                  {(o) => (
                    <button
                      type="button"
                      data-on={clearAfter() === o.value ? "" : undefined}
                      onClick={() => {
                        setClearAfter(o.value);
                        setMenu(false);
                      }}
                    >
                      {o.label()}
                      <Show when={clearAfter() === o.value}>
                        <Symbol size={18}>check</Symbol>
                      </Show>
                    </button>
                  )}
                </For>
              </Menu>
            </Show>
          </div>
          <button type="button" class="save" disabled={saving()} onClick={save}>
            <Trans>Save</Trans>
          </button>
        </footer>
      </Sheet>
    </Dialog>
  );
}

const Sheet = styled("div", {
  base: {
    width: "min(480px, calc(100vw - 32px))",
    display: "flex",
    flexDirection: "column",
    padding: "20px 24px 24px",
    color: "var(--md-sys-color-on-surface)",
    "& header": { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "18px" },
    "& h2": { margin: 0, fontSize: "20px", fontWeight: 800 },
    "& .icon": {
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .label": { margin: "20px 0 8px", fontSize: "14px", fontWeight: 700 },
    "& .count": { alignSelf: "flex-end", marginTop: "6px", fontSize: "11.5px", color: "var(--md-sys-color-outline)" },
    "& footer": { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", marginTop: "18px" },
    "& .clear": { position: "relative" },
    "& .select": {
      display: "flex",
      alignItems: "center",
      gap: "4px",
      height: "38px",
      padding: "0 8px 0 0",
      border: "none",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
    },
    "& .save": {
      height: "40px",
      padding: "0 28px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 800,
      color: "#fff",
      background: "#10b981",
      transition: "filter 0.12s",
      _hover: { filter: "brightness(1.08)" },
      _disabled: { opacity: 0.6, cursor: "default" },
    },
  },
});

const Preview = styled("div", {
  base: {
    alignSelf: "center",
    width: "min(360px, 100%)",
    overflow: "hidden",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    "& .banner": { height: "64px", background: "color-mix(in srgb, var(--md-sys-color-primary) 55%, var(--md-sys-color-surface-container-high))" },
    "& .head": { display: "flex", alignItems: "flex-start", gap: "10px", padding: "0 14px", marginTop: "-36px" },
    "& .avatar": {
      flexShrink: 0,
      borderRadius: "50%",
      boxShadow: "0 0 0 5px var(--md-sys-color-surface-container-high)",
    },
    "& .bubble": {
      position: "relative",
      marginTop: "40px",
      maxWidth: "220px",
      padding: "8px 12px",
      borderRadius: "14px",
      fontSize: "13px",
      lineHeight: 1.35,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      overflowWrap: "anywhere",
      animation: "gangioPopIn 0.2s cubic-bezier(0.34, 1.4, 0.64, 1) both",
    },
    "& .bubble[data-empty]": { color: "var(--md-sys-color-outline)", fontStyle: "italic" },
    "& .bubble .dot": { position: "absolute", borderRadius: "50%", background: "var(--md-sys-color-surface-container-highest)" },
    "& .bubble .a": { width: "9px", height: "9px", left: "-3px", top: "-4px" },
    "& .bubble .b": { width: "5px", height: "5px", left: "-9px", top: "-10px" },
    "& .who": { display: "flex", flexDirection: "column", gap: "2px", padding: "10px 16px 16px" },
    "& .who strong": { fontSize: "18px", fontWeight: 800 },
    "& .who span": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Field = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: "6px",
    height: "46px",
    padding: "0 6px",
    borderRadius: "10px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    transition: "box-shadow 0.12s",
    "&:focus-within": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    "& .emoji": {
      display: "grid",
      placeItems: "center",
      width: "34px",
      height: "34px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      fontSize: "20px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "transform 0.12s",
      _hover: { transform: "scale(1.12)" },
    },
    "& input": {
      flex: 1,
      minWidth: 0,
      height: "100%",
      border: "none",
      outline: "none",
      font: "inherit",
      fontSize: "15px",
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
    },
  },
});

const Grid = styled("div", {
  base: {
    position: "absolute",
    zIndex: 2,
    left: 0,
    bottom: "calc(100% + 8px)",
    display: "grid",
    gridTemplateColumns: "repeat(8, 36px)",
    gap: "2px",
    padding: "8px",
    borderRadius: "12px",
    background: "var(--md-sys-color-surface-container-lowest, var(--md-sys-color-surface-container))",
    boxShadow: "0 8px 24px rgba(0,0,0,0.35), 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    transformOrigin: "bottom left",
    animation: "gangioPopIn 0.18s cubic-bezier(0.34, 1.4, 0.64, 1) both",
    "& button": {
      width: "36px",
      height: "36px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      fontSize: "20px",
      background: "transparent",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)" },
    },
    "& button[data-on]": { background: "color-mix(in srgb, var(--md-sys-color-primary) 22%, transparent)" },
    "& .none": {
      gridColumn: "1 / -1",
      width: "100%",
      height: "30px",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
    },
  },
});

const Menu = styled("div", {
  base: {
    position: "absolute",
    zIndex: 2,
    left: 0,
    bottom: "calc(100% + 6px)",
    minWidth: "200px",
    display: "flex",
    flexDirection: "column",
    gap: "1px",
    padding: "6px",
    borderRadius: "8px",
    background: "var(--md-sys-color-surface-container-lowest, var(--md-sys-color-surface-container))",
    boxShadow: "0 8px 24px rgba(0,0,0,0.35), 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    transformOrigin: "bottom left",
    animation: "gangioPopIn 0.18s cubic-bezier(0.34, 1.4, 0.64, 1) both",
    "& small": {
      padding: "4px 8px 6px",
      fontSize: "11px",
      fontWeight: 800,
      letterSpacing: "0.05em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-outline)",
    },
    "& button": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      height: "32px",
      padding: "0 8px",
      border: "none",
      borderRadius: "4px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 500,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)" },
    },
    "& button[data-on]": { color: "var(--md-sys-color-on-surface)" },
  },
});
