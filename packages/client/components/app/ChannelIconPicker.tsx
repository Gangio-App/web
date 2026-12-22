import { For, Show, createMemo, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

export const CHANNEL_ICON_COLORS: (string | null)[] = [
  null,
  "#c4b5fd",
  "#93c5fd",
  "#67e8f9",
  "#6ee7b7",
  "#fde047",
  "#fb923c",
  "#f87171",
  "#f472b6",
  "#ef4444",
  "#a855f7",
  "#10b981",
  "#94a3b8",
];

export const CHANNEL_ICON_SETS: { label: string; icons: string[] }[] = [
  {
    label: "General",
    icons: [
      "tag", "chat", "forum", "help", "campaign", "notifications",
      "assignment", "description", "info", "link", "push_pin", "language",
      "alternate_email", "home", "folder", "bookmark",
    ],
  },
  {
    label: "Community",
    icons: [
      "waving_hand", "group", "person_add", "shield", "verified", "star",
      "lock", "smart_toy", "settings", "history", "workspace_premium", "redeem",
      "celebration", "calendar_month", "confirmation_number", "favorite",
    ],
  },
  {
    label: "Gaming & Media",
    icons: [
      "sports_esports", "stadia_controller", "emoji_events", "military_tech",
      "photo_library", "image", "movie", "music_note", "headphones", "mic",
      "videocam", "palette", "tv", "podcasts", "rocket_launch", "bolt",
    ],
  },
  {
    label: "Nature & Objects",
    icons: [
      "local_fire_department", "auto_awesome", "diamond", "crown", "eco",
      "pets", "dark_mode", "wb_sunny", "water_drop", "public", "flight",
      "local_cafe", "school", "code", "terminal", "key",
    ],
  },
];

export const CHANNEL_EMOJI_ICONS = [
  "💬", "📢", "📌", "🎮", "🎵", "🎨", "📸", "🎬",
  "🔗", "🔥", "⭐", "💎", "👑", "🛡️", "🤖", "🎉",
  "💜", "🚀", "⚡", "🌍", "📝", "❓", "🔒", "🏆",
  "🎧", "🎤", "🎭", "🍕", "☕", "🌸", "🐾", "✨",
];

export interface ChannelIconPickerProps {
  icon: string | null;
  color: string | null;
  fallbackIcon?: string;
  onChange: (icon: string | null, color: string | null) => void;
}

/**
 * Floating icon + emoji + color picker button & popover for channels.
 */
export function ChannelIconPicker(props: ChannelIconPickerProps) {
  const { t } = useLingui();
  const [open, setOpen] = createSignal(false);
  const [pos, setPos] = createSignal({ left: 0, top: 0 });
  const [tab, setTab] = createSignal<"icons" | "emoji">("icons");
  const [query, setQuery] = createSignal("");

  let btn!: HTMLButtonElement;
  let popoverEl: HTMLDivElement | undefined;

  onMount(() => {
    const onDown = (e: MouseEvent) => {
      if (!open()) return;
      const target = e.target as Node;
      if (!popoverEl?.contains(target) && !btn?.contains(target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    onCleanup(() => document.removeEventListener("mousedown", onDown));
  });

  function toggle() {
    if (open()) {
      setOpen(false);
      return;
    }
    const r = btn.getBoundingClientRect();
    const w = 310;
    const h = 340;
    const left = Math.min(window.innerWidth - w - 12, Math.max(12, r.left));
    const top = r.bottom + 8 + h > window.innerHeight ? Math.max(12, r.top - h - 8) : r.bottom + 8;
    setPos({ left, top });
    setOpen(true);
  }

  const filteredSets = createMemo(() => {
    const q = query().trim().toLowerCase();
    return CHANNEL_ICON_SETS.map((s) => ({
      ...s,
      icons: q ? s.icons.filter((ic) => ic.includes(q.replace(/\s+/g, "_"))) : s.icons,
    })).filter((s) => s.icons.length > 0);
  });

  return (
    <>
      <IconPickBtn
        ref={btn}
        type="button"
        aria-label={t`Choose channel icon`}
        data-open={open() ? "" : undefined}
        onClick={toggle}
        style={props.color ? { color: props.color } : undefined}
      >
        <Show
          when={props.icon}
          fallback={<Symbol size={20}>{props.fallbackIcon ?? "mood"}</Symbol>}
        >
          {(ic) =>
            ic().startsWith("emoji:") ? (
              <span style={{ "font-size": "18px", "line-height": 1 }}>{ic().slice(6)}</span>
            ) : (
              <Symbol size={20}>{ic()}</Symbol>
            )
          }
        </Show>
      </IconPickBtn>

      <Show when={open()}>
        <Portal mount={document.getElementById("floating") ?? document.body}>
          <IconPickerPopover
            ref={popoverEl}
            style={{ left: `${pos().left}px`, top: `${pos().top}px` }}
          >
            <div class="tabs">
              <button type="button" data-on={tab() === "icons" ? "" : undefined} onClick={() => setTab("icons")}>
                <Trans>Icons</Trans>
              </button>
              <button type="button" data-on={tab() === "emoji" ? "" : undefined} onClick={() => setTab("emoji")}>
                <Trans>Emoji</Trans>
              </button>
              <Show when={props.icon || props.color}>
                <button
                  type="button"
                  class="clear"
                  onClick={() => props.onChange(null, null)}
                >
                  <Trans>Reset</Trans>
                </button>
              </Show>
            </div>
            <Show when={tab() === "icons"}>
              <input
                class="search"
                placeholder={t`Search icons`}
                value={query()}
                onInput={(e) => setQuery(e.currentTarget.value)}
              />
              <div class="swatches">
                <For each={CHANNEL_ICON_COLORS}>
                  {(c) => (
                    <button
                      type="button"
                      class="sw"
                      data-on={props.color === c ? "" : undefined}
                      style={{ background: c ?? "var(--md-sys-color-surface-container-highest)" }}
                      onClick={() => props.onChange(props.icon, c)}
                    />
                  )}
                </For>
              </div>
              <Show when={props.color && !props.icon}>
                <div class="hint">
                  <Trans>Color only: it goes on the channel's own icon. Pick an icon below to add one.</Trans>
                </div>
              </Show>
              <div class="grid-scroll">
                <For each={filteredSets()}>
                  {(set) => (
                    <>
                      <div class="grp">{set.label}</div>
                      <div class="grid">
                        <For each={set.icons}>
                          {(ic) => (
                            <button
                              type="button"
                              class="ic"
                              data-on={props.icon === ic ? "" : undefined}
                              style={props.color ? { color: props.color } : undefined}
                              onClick={() => {
                                props.onChange(ic, props.color);
                                setOpen(false);
                              }}
                            >
                              <Symbol size={20}>{ic}</Symbol>
                            </button>
                          )}
                        </For>
                      </div>
                    </>
                  )}
                </For>
              </div>
            </Show>
            <Show when={tab() === "emoji"}>
              <div class="grid">
                <For each={CHANNEL_EMOJI_ICONS}>
                  {(em) => (
                    <button
                      type="button"
                      class="ic"
                      data-on={props.icon === `emoji:${em}` ? "" : undefined}
                      onClick={() => {
                        props.onChange(`emoji:${em}`, props.color);
                        setOpen(false);
                      }}
                    >
                      <span style={{ "font-size": "19px" }}>{em}</span>
                    </button>
                  )}
                </For>
              </div>
            </Show>
          </IconPickerPopover>
        </Portal>
      </Show>
    </>
  );
}

const IconPickBtn = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "44px",
    height: "44px",
    flexShrink: 0,
    border: "none",
    borderRadius: "12px",
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-highest)",
    transition: "background 0.14s, box-shadow 0.14s",
    _hover: { background: "var(--md-sys-color-surface-container-high)" },
    "&[data-open]": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
  },
});

const IconPickerPopover = styled("div", {
  base: {
    position: "fixed",
    zIndex: 1200,
    width: "310px",
    padding: "12px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 20px 50px -12px rgba(0,0,0,0.75), inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
    animation: "gangioFlyIn 0.16s cubic-bezier(.22,1,.36,1) both",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    "& .tabs": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      "& button": {
        height: "28px",
        padding: "0 12px",
        border: "none",
        borderRadius: "8px",
        font: "inherit",
        fontSize: "12.5px",
        fontWeight: 700,
        cursor: "pointer",
        color: "var(--md-sys-color-on-surface-variant)",
        background: "transparent",
      },
      "& button[data-on]": {
        color: "var(--md-sys-color-on-surface)",
        background: "var(--md-sys-color-surface-container-highest)",
      },
      "& button.clear": { marginLeft: "auto", color: "var(--md-sys-color-primary)" },
    },
    "& .search": {
      height: "34px",
      padding: "0 12px",
      border: "none",
      borderRadius: "10px",
      outline: "none",
      font: "inherit",
      fontSize: "13px",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .swatches": { display: "flex", flexWrap: "wrap", gap: "6px" },
    "& .sw": {
      width: "20px",
      height: "20px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      "&[data-on]": { boxShadow: "0 0 0 2px var(--md-sys-color-surface-container), 0 0 0 4px var(--md-sys-color-primary)" },
    },
    "& .hint": { fontSize: "12px", lineHeight: 1.4, color: "var(--md-sys-color-on-surface-variant)" },
    "& .grid-scroll": { maxHeight: "190px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px" },
    "& .grp": { fontSize: "11px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--md-sys-color-outline)" },
    "& .grid": { display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: "4px" },
    "& .ic": {
      display: "grid",
      placeItems: "center",
      height: "34px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { background: "var(--md-sys-color-surface-container-highest)", color: "var(--md-sys-color-on-surface)" },
      "&[data-on]": { background: "color-mix(in srgb, var(--md-sys-color-primary) 18%, transparent)", color: "var(--md-sys-color-primary)" },
    },
  },
});
