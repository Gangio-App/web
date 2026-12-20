import { For, Show, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";

import { styled } from "styled-system/jsx";

import { saveChannelMeta } from "@revolt/common/lib/gangio";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { ChannelIconPicker } from "../../app/ChannelIconPicker";
import { useModals } from "..";
import { Modals } from "../types";

import { Chip, Choice, CreateSheet, FieldLabel, NameField } from "./CreateSheet";

type ChannelKind = "Text" | "Voice" | "Link" | "Media";

/**
 * Modal to create a new server channel (Text, Voice, Link, Media + floating Icon Picker + Private toggle)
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
  const [allowedRoles, setAllowedRoles] = createSignal<string[]>([]);
  const [isPrivate, setIsPrivate] = createSignal(false);
  const [iconPick, setIconPick] = createSignal<string | null>(null);
  const [iconColor, setIconColor] = createSignal<string | null>(null);
  const [category, setCategory] = createSignal<string | undefined>(
    // eslint-disable-next-line solid/reactivity
    props.category,
  );
  const [busy, setBusy] = createSignal(false);

  let input!: HTMLInputElement;

  onMount(() => {
    setTimeout(() => input?.focus(), 50);
  });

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

  const [seats, setSeats] = createSignal(0);
  async function onSubmit() {
    setBusy(true);
    try {
      const data = { ...(kind() === "Voice" && seats() ? { voice: { max_users: seats() } } : {}), type: kind() === "Voice" ? "Voice" as const : "Text" as const, name: name().trim() };
      const channel = isPrivate()
        ? await props.server.createPrivateChannel(data, allowedRoles())
        : await props.server.createChannel(data);

      if (kind() === "Link" || kind() === "Media" || iconPick() || iconColor()) {
        await saveChannelMeta(state.auth.getSession()?.token, props.server.id, channel.id, {
          ...(kind() === "Link" ? { kind: "link", url: linkUrl().trim() } : {}),
          ...(kind() === "Media" ? { kind: "media" } : {}),
          ...(iconPick() ? { icon: iconPick()! } : {}),
          ...(iconColor() ? { color: iconColor()! } : {}),
        });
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
      } else if (kind() !== "Link") {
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

        <div>
          <FieldLabel>
            <Trans>Channel name</Trans>
          </FieldLabel>
          <NameRow>
            <ChannelIconPicker
              icon={iconPick()}
              color={iconColor()}
              onChange={(ic, col) => {
                setIconPick(ic);
                setIconColor(col);
              }}
            />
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
        </div>

        <Show when={kind() === "Voice"}>
          <label>Room capacity
            <select style={{display:"block",width:"100%",padding:"10px","border-radius":"10px",background:"var(--md-sys-color-surface-container-high)",color:"inherit"}}
              value={seats()} onChange={e => setSeats(Number(e.currentTarget.value))}>
              <For each={[0,2,3,4,5,6,8,10,12,16,20,25,32,50,99]}>{n =>
                <option value={n}>{n ? n + " people" : "Unlimited"}</option>
              }</For>
            </select>
          </label>
        </Show>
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
            <span><Trans>Only the owner and selected roles can view this channel.</Trans></span>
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
        <Show when={isPrivate()}>
          <div style={{display:"grid",gap:"8px","max-height":"150px",overflow:"auto"}}>
            <For each={[...props.server.roles.entries()]}>{([id, role]) =>
              <label><input type="checkbox" checked={allowedRoles().includes(id)}
                onChange={e => setAllowedRoles(old => e.currentTarget.checked ? [...old, id] : old.filter(v => v !== id))}/> {role.name}</label>
            }</For>
          </div>
        </Show>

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
