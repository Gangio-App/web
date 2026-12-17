import { For, Show, createMemo, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Permission } from "stoat.js";
import { styled } from "styled-system/jsx";

import { saveChannelMeta } from "@revolt/common/lib/gangio";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

import { Chip, Choice, CreateSheet, FieldLabel, NameField } from "./CreateSheet";

type ChannelKind = "Text" | "Voice" | "Link" | "Media";

const ICON_COLORS = [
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

const ICON_SETS: { label: string; icons: string[] }[] = [
  {
    label: "General",
    icons: [
      "tag", "chat", "forum", "help", "campaign", "notifications",
      "assignment", "description", "info", "link", "push_pin", "language",
      "alternate_email", "home", "photo_library", "image", "movie", "music_note",
    ],
  },
  {
    label: "Community",
    icons: [
      "waving_hand", "group", "person_add", "shield", "verified", "star",
      "lock", "smart_toy", "settings", "history", "workspace_premium", "redeem",
      "celebration", "calendar_month", "confirmation_number", "favorite", "sports_esports", "bolt",
    ],
  },
];

const EMOJI_ICONS = [
  "💬", "📢", "📌", "🎮", "🎵", "🎨", "📸", "🎬",
  "🔗", "🔥", "⭐", "💎", "👑", "🛡️", "🤖", "🎉",
  "💜", "🚀", "⚡", "🌍", "📝", "❓", "🔒", "🏆",
];

/**
 * Modal to create a new server channel (Text, Voice, Link, Media + Icon Picker + Private toggle)
 */
export function CreateChannelModal(
  props: DialogProps & Modals & { type: "create_channel" },
) {
  const { t } = useLingui();
  const state = useState();
  const navigate = useNavigate();
  const { showError } = useModals();

  const [name, setName] = createSignal("");
  const [kind, setKind] = createSignal<ChannelKind>("Text");
  const [linkUrl, setLinkUrl] = createSignal("");
  const [isPrivate, setIsPrivate] = createSignal(false);
  const [iconPick, setIconPick] = createSignal<string | null>(null);
  const [iconColor, setIconColor] = createSignal<string | null>(null);
  const [pickerOpen, setPickerOpen] = createSignal(false);
  const [pickerTab, setPickerTab] = createSignal<"icons" | "emoji">("icons");
  const [iconQuery, setIconQuery] = createSignal("");
  const [category, setCategory] = createSignal<string | undefined>(
    // eslint-disable-next-line solid/reactivity
    props.category,
  );
  const [busy, setBusy] = createSignal(false);

  let input!: HTMLInputElement;
  onMount(() => setTimeout(() => input?.focus(), 50));

  const categories = () => props.server.categories ?? [];

  const defaultIcon = () => {
    switch (kind()) {
      case "Voice":
        return "volume_up";
      case "Link":
        return "link";
      case "Media":
        return "photo_library";
      default:
        return "tag";
    }
  };

  const canSubmit = () => {
    if (!name().trim()) return false;
    if (kind() === "Link" && !/^https?:\/\/\S+/i.test(linkUrl().trim())) return false;
    return true;
  };

  const filteredSets = createMemo(() => {
    const q = iconQuery().trim().toLowerCase();
    return ICON_SETS.map((s) => ({
      ...s,
      icons: q ? s.icons.filter((ic) => ic.includes(q.replace(/\s+/g, "_"))) : s.icons,
    })).filter((s) => s.icons.length > 0);
  });

  async function onSubmit() {
    setBusy(true);
    try {
      const apiType = kind() === "Voice" ? "Voice" : "Text";
      const channel = await props.server.createChannel({
        type: apiType,
        name: name().trim(),
      });

      if (isPrivate()) {
        await channel.setPermissions(undefined, { a: 0, d: Number(Permission.ViewChannel) });
      }

      if (kind() === "Link" || kind() === "Media" || iconPick() || iconColor()) {
        await saveChannelMeta(state.auth.getSession()?.token, props.server.id, channel.id, {
          ...(kind() === "Link" ? { kind: "link", url: linkUrl().trim() } : {}),
          ...(kind() === "Media" ? { kind: "media" } : {}),
          ...(iconPick() ? { icon: iconPick()! } : {}),
          ...(iconColor() ? { color: iconColor()! } : {}),
        }).catch(() => {});
      }

      // put it in the chosen category
      const target = category();
      if (target) {
        await props.server.edit({
          categories: categories().map((cat) => ({
            ...cat,
            channels:
              cat.id === target
                ? [...cat.channels.filter((id) => id !== channel.id), channel.id]
                : cat.channels.filter((id) => id !== channel.id),
          })),
        });
      }

      if (props.cb) {
        props.cb(channel);
      } else {
        navigate(`/server/${props.server.id}/channel/${channel.id}`);
      }

      props.onClose();
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={24}>
      <CreateSheet
        icon={defaultIcon()}
        title={<Trans>Create channel</Trans>}
        subtitle={<Trans>in {props.server.name}</Trans>}
        submitText={<Trans>Create channel</Trans>}
        canSubmit={canSubmit()}
        busy={busy()}
        onCancel={props.onClose}
        onSubmit={onSubmit}
      >
        <div>
          <FieldLabel>
            <Trans>Channel type</Trans>
          </FieldLabel>
          <Types>
            <Choice type="button" data-on={kind() === "Text" ? "" : undefined} onClick={() => setKind("Text")}>
              <span class="tile"><Symbol size={20}>tag</Symbol></span>
              <span class="text">
                <b><Trans>Text</Trans></b>
                <span><Trans>Send messages, images, GIFs and emoji</Trans></span>
              </span>
              <span class="dot" />
            </Choice>
            <Choice type="button" data-on={kind() === "Voice" ? "" : undefined} onClick={() => setKind("Voice")}>
              <span class="tile"><Symbol size={20}>volume_up</Symbol></span>
              <span class="text">
                <b><Trans>Voice</Trans></b>
                <span><Trans>Hang out with voice, video and screen share</Trans></span>
              </span>
              <span class="dot" />
            </Choice>
            <Choice type="button" data-on={kind() === "Link" ? "" : undefined} onClick={() => setKind("Link")}>
              <span class="tile"><Symbol size={20}>link</Symbol></span>
              <span class="text">
                <b><Trans>Link</Trans></b>
                <span><Trans>Shortcut to an external website</Trans></span>
              </span>
              <span class="dot" />
            </Choice>
            <Choice type="button" data-on={kind() === "Media" ? "" : undefined} onClick={() => setKind("Media")}>
              <span class="tile"><Symbol size={20}>photo_library</Symbol></span>
              <span class="text">
                <b><Trans>Media</Trans></b>
                <span><Trans>Posts built around images and videos</Trans></span>
              </span>
              <span class="dot" />
            </Choice>
          </Types>
        </div>

        <div style={{ position: "relative" }}>
          <FieldLabel>
            <Trans>Channel name</Trans>
          </FieldLabel>
          <NameRow>
            <IconPickBtn
              type="button"
              aria-label={t`Choose channel icon`}
              data-open={pickerOpen() ? "" : undefined}
              onClick={() => setPickerOpen((v) => !v)}
              style={iconColor() ? { color: iconColor()! } : undefined}
            >
              <Show
                when={iconPick()}
                fallback={<Symbol size={20}>mood</Symbol>}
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
            <NameField style={{ flex: 1 }}>
              <Symbol size={20} style={iconColor() ? { color: iconColor()! } : undefined}>
                {iconPick() && !iconPick()!.startsWith("emoji:") ? iconPick()! : defaultIcon()}
              </Symbol>
              <input
                ref={input}
                value={name()}
                maxLength={32}
                placeholder={kind() === "Voice" ? t`Lounge` : t`new-channel`}
                onInput={(event) => setName(event.currentTarget.value)}
              />
              <span class="count">{32 - name().length}</span>
            </NameField>
          </NameRow>

          <Show when={pickerOpen()}>
            <IconPickerCard>
              <div class="tabs">
                <button type="button" data-on={pickerTab() === "icons" ? "" : undefined} onClick={() => setPickerTab("icons")}>
                  <Trans>Icons</Trans>
                </button>
                <button type="button" data-on={pickerTab() === "emoji" ? "" : undefined} onClick={() => setPickerTab("emoji")}>
                  <Trans>Emoji</Trans>
                </button>
                <Show when={iconPick() || iconColor()}>
                  <button
                    type="button"
                    class="clear"
                    onClick={() => {
                      setIconPick(null);
                      setIconColor(null);
                    }}
                  >
                    <Trans>Reset</Trans>
                  </button>
                </Show>
              </div>
              <Show when={pickerTab() === "icons"}>
                <input
                  class="search"
                  placeholder={t`Search icons`}
                  value={iconQuery()}
                  onInput={(e) => setIconQuery(e.currentTarget.value)}
                />
                <div class="swatches">
                  <For each={ICON_COLORS}>
                    {(c) => (
                      <button
                        type="button"
                        class="sw"
                        data-on={iconColor() === c ? "" : undefined}
                        style={{ background: c ?? "var(--md-sys-color-surface-container-highest)" }}
                        onClick={() => setIconColor(c)}
                      />
                    )}
                  </For>
                </div>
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
                                data-on={iconPick() === ic ? "" : undefined}
                                style={iconColor() ? { color: iconColor()! } : undefined}
                                onClick={() => {
                                  setIconPick(ic);
                                  setPickerOpen(false);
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
              <Show when={pickerTab() === "emoji"}>
                <div class="grid">
                  <For each={EMOJI_ICONS}>
                    {(em) => (
                      <button
                        type="button"
                        class="ic"
                        data-on={iconPick() === `emoji:${em}` ? "" : undefined}
                        onClick={() => {
                          setIconPick(`emoji:${em}`);
                          setPickerOpen(false);
                        }}
                      >
                        <span style={{ "font-size": "19px" }}>{em}</span>
                      </button>
                    )}
                  </For>
                </div>
              </Show>
            </IconPickerCard>
          </Show>
        </div>

        <Show when={kind() === "Link"}>
          <div>
            <FieldLabel>
              <Trans>Destination URL</Trans>
            </FieldLabel>
            <NameField>
              <Symbol size={20}>language</Symbol>
              <input
                type="url"
                value={linkUrl()}
                placeholder="https://example.com"
                onInput={(e) => setLinkUrl(e.currentTarget.value)}
              />
            </NameField>
          </div>
        </Show>

        <PrivateRow>
          <div class="info">
            <strong>
              <Symbol size={16}>lock</Symbol>
              <Trans>Private channel</Trans>
            </strong>
            <span><Trans>Only selected members and roles will be able to view this channel.</Trans></span>
          </div>
          <SwitchBtn
            type="button"
            role="switch"
            aria-checked={isPrivate()}
            data-on={isPrivate() ? "" : undefined}
            onClick={() => setIsPrivate((v) => !v)}
          >
            <span class="knob" />
          </SwitchBtn>
        </PrivateRow>

        <Show when={categories().length}>
          <div>
            <FieldLabel>
              <Trans>Category</Trans>
            </FieldLabel>
            <Chips>
              <Chip type="button" data-on={!category() ? "" : undefined} onClick={() => setCategory(undefined)}>
                <Trans>None</Trans>
              </Chip>
              <For each={categories()}>
                {(cat) => (
                  <Chip
                    type="button"
                    data-on={category() === cat.id ? "" : undefined}
                    onClick={() => setCategory(cat.id)}
                  >
                    {cat.title}
                  </Chip>
                )}
              </For>
            </Chips>
          </div>
        </Show>
      </CreateSheet>
    </Dialog>
  );
}

const Types = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "6px" },
});

const Chips = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px",
    maxHeight: "96px",
    overflowY: "auto",
  },
});

const NameRow = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "8px" },
});

const IconPickBtn = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "46px",
    height: "46px",
    flexShrink: 0,
    border: "none",
    borderRadius: "14px",
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-highest)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    transition: "background 0.14s, box-shadow 0.14s",
    _hover: { background: "var(--md-sys-color-surface-container-high)" },
    "&[data-open]": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
  },
});

const IconPickerCard = styled("div", {
  base: {
    marginTop: "8px",
    padding: "12px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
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
      "&[data-on]": { boxShadow: "0 0 0 2px var(--md-sys-color-surface-container-high), 0 0 0 4px var(--md-sys-color-primary)" },
    },
    "& .grid-scroll": { maxHeight: "170px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px" },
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

const PrivateRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    padding: "12px 14px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container-high)",
    "& .info": { display: "flex", flexDirection: "column", gap: "2px" },
    "& .info strong": { display: "flex", alignItems: "center", gap: "6px", fontSize: "14px", fontWeight: 700 },
    "& .info span": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const SwitchBtn = styled("button", {
  base: {
    position: "relative",
    width: "44px",
    height: "24px",
    flexShrink: 0,
    padding: "3px",
    border: "none",
    borderRadius: "999px",
    cursor: "pointer",
    background: "var(--md-sys-color-surface-container-highest)",
    transition: "background 0.16s",
    "& .knob": {
      display: "block",
      width: "18px",
      height: "18px",
      borderRadius: "50%",
      background: "var(--md-sys-color-on-surface-variant)",
      transition: "transform 0.16s, background 0.16s",
    },
    "&[data-on]": { background: "var(--md-sys-color-primary)" },
    "&[data-on] .knob": {
      transform: "translateX(20px)",
      background: "var(--md-sys-color-on-primary)",
    },
  },
});
