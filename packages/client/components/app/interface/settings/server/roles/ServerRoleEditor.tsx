import { createFormControl, createFormGroup } from "solid-forms";
import { For, Show, createMemo, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { API, Server, ServerRole } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useState } from "@revolt/state";
import { refreshRoleIcons, roleIconsFor, saveRoleIcon, serverBoostLevel } from "@revolt/common/lib/gangio";
import type { RoleIconInput } from "@revolt/common/lib/gangio";
import { RoleIcon } from "@revolt/app/interface/RoleIcon";
import { useModals } from "@revolt/modal";
import { Avatar, CircularProgress, ColouredText, Form2 } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useSettingsNavigation } from "../../Settings";
import { SaveBar } from "../../SaveBar";
import { TextInput } from "../../_layout/Fields";
import { Callout, SettingsCard, SettingsRow, Toggle } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";
import { RoleMembers } from "./RoleMembers";
import { ChannelPermissionsEditor } from "../../channel/permissions/ChannelPermissionsEditor";

const SOLID = [
  "#7B68EE", "#3498DB", "#1ABC9C", "#2ECC71", "#F1C40F", "#FF7F50", "#FD6671", "#E91E63", "#D468EE",
  "#594CAD", "#206694", "#11806A", "#1F8B4C", "#C27C0E", "#CD5B45", "#FF424F", "#AD1457", "#954AA8",
];

/** Two-colour presets for the Level 3 gradient style */
const GRADIENTS: [string, string][] = [
  ["#e23b4a", "#ff8a65"],
  ["#f6a03c", "#ffd36e"],
  ["#2ecc71", "#a8e063"],
  ["#36d1dc", "#5b86e5"],
  ["#7f7fd5", "#c3a6ff"],
  ["#ff6fd8", "#ff9a8b"],
  ["#d9a7a0", "#f3d5c8"],
  ["#b8956a", "#f2dfb5"],
  ["#86a789", "#cfe8c1"],
  ["#bdc3c7", "#eef2f3"],
  ["#8e7cc3", "#b8a9e8"],
  ["#c06c84", "#f0a6ca"],
];

/** Build the stored value: the first colour repeats so the shimmer loops seamlessly */
const gradient = (a: string, b: string) => `linear-gradient(90deg, ${a}, ${b}, ${a})`;

/** Pull the two colours back out of a stored gradient */
function parseGradient(value?: string | null): [string, string] | undefined {
  if (!value?.includes("gradient")) return;
  const hex = value.match(/#[0-9a-f]{3,8}/gi);
  return hex && hex.length >= 2 ? [hex[0], hex[1]] : undefined;
}

/**
 * Role editor: name, colour or gradient, display, permissions
 */
export function ServerRoleEditor(props: { context: Server; roleId: string }) {
  const { t } = useLingui();
  const client = useClient();
  const { openModal } = useModals();
  const { navigate } = useSettingsNavigation();

  const role = createMemo(() => props.context.orderedRoles.find((r) => r.id == props.roleId) as ServerRole);
  const level = () => serverBoostLevel(props.context.id);
  const [tab, setTab] = createSignal<"display" | "permissions" | "members">("display");

  /* eslint-disable solid/reactivity */
  const editGroup = createFormGroup({
    name: createFormControl(role()?.name || ""),
    colour: createFormControl<string | null>(role()?.colour || null),
    hoist: createFormControl(role()?.hoist == true),
  });
  /* eslint-enable solid/reactivity */

  const colour = () => editGroup.controls.colour.value;
  const pair = () => parseGradient(colour());
  const [mode, setMode] = createSignal<"solid" | "gradient">(pair() ? "gradient" : "solid");
  // the two colours being built, kept even while you flip back to solid
  const [draft, setDraft] = createSignal<[string, string]>(pair() ?? GRADIENTS[4]);

  function setColour(value: string | null) {
    editGroup.controls.colour.setValue(value);
    editGroup.controls.colour.markDirty(true);
  }

  function setStop(index: 0 | 1, value: string) {
    const next = [...draft()] as [string, string];
    next[index] = value;
    setDraft(next);
    setColour(gradient(next[0], next[1]));
  }

  async function onSubmit() {
    const changes: API.DataEditRole = {};
    if (editGroup.controls.name.isDirty) changes.name = editGroup.controls.name.value.trim();
    if (editGroup.controls.hoist.isDirty) changes.hoist = editGroup.controls.hoist.value;
    if (editGroup.controls.colour.isDirty) changes.colour = editGroup.controls.colour.value ?? null;
    await props.context.editRole(props.roleId, changes);
    for (const control of Object.values(editGroup.controls)) control.markDirty(false);
  }

  function onReset() {
    editGroup.controls.name.setValue(role()?.name || "");
    editGroup.controls.hoist.setValue(role()?.hoist || false);
    editGroup.controls.colour.setValue(role()?.colour || null);
    setMode(parseGradient(role()?.colour) ? "gradient" : "solid");
    for (const control of Object.values(editGroup.controls)) control.markDirty(false);
  }

  const submit = Form2.useSubmitHandler(editGroup, onSubmit);

  const me = () => client().user;
  const state = useState();
  const token = () => state.auth.getSession()?.token;

  const currentIcon = () => roleIconsFor(props.context.id)?.[props.roleId];
  const isSelectedEmoji = (emojiId: string) => {
    const icon = currentIcon();
    return icon?.type === "emoji" && icon.emoji === emojiId;
  };
  const [iconBusy, setIconBusy] = createSignal(false);
  const [iconError, setIconError] = createSignal<string>();
  const [emojiOpen, setEmojiOpen] = createSignal(false);
  const [unicodeDraft, setUnicodeDraft] = createSignal("");
  const [draggingIcon, setDraggingIcon] = createSignal(false);
  let iconInputRef: HTMLInputElement | undefined;
  const QUICK_EMOJIS = ["👑", "⭐", "🔥", "💎", "🛡️", "⚡", "🎮", "🎨", "🎵", "💜", "🏆", "🚀"];
  onMount(() => {
    void refreshRoleIcons(props.context.id);
  });

  async function applyIcon(icon: RoleIconInput) {
    setIconBusy(true);
    setIconError();
    try {
      await saveRoleIcon(token(), props.context.id, props.roleId, icon);
    } catch (e) {
      setIconError((e as Error).message);
    } finally {
      setIconBusy(false);
    }
  }

  function pickIcon(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setIconError(t`Pick an image file`);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const size = 128;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d")!;
      const scale = Math.min(size / img.width, size / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.imageSmoothingEnabled = scale < 1;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      URL.revokeObjectURL(url);
      void applyIcon({ type: "image", image: canvas.toDataURL("image/png") });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setIconError(t`That image couldn't be read`);
    };
    img.src = url;
  }

  return (
    <Page>
      <div class="tabs" role="tablist">
        <button role="tab" aria-selected={tab() === "display"} onClick={() => setTab("display")}>
          <Trans>Display</Trans>
        </button>
        <button role="tab" aria-selected={tab() === "permissions"} onClick={() => setTab("permissions")}>
          <Trans>Permissions</Trans>
        </button>
        <button role="tab" aria-selected={tab() === "members"} onClick={() => setTab("members")}>
          <Trans>Members</Trans>
        </button>
      </div>

      <Show when={tab() === "display"}>
      <SettingsSection id="display" title={<Trans>Display</Trans>} description={<Trans>Name and colour shown on members with this role.</Trans>}>
        <SettingsCard>
          <div class="pad">
            <TextInput
              label={t`Role name`}
              maxLength={32}
              count={editGroup.controls.name.value.length}
              value={editGroup.controls.name.value}
              onInput={(e) => {
                editGroup.controls.name.setValue(e.currentTarget.value);
                editGroup.controls.name.markDirty(true);
              }}
            />
          </div>

          <div class="pad">
            <div class="label-row">
              <span class="label">
                <Trans>Role colour</Trans>
              </span>
              <div class="modes">
                <button data-on={mode() === "solid" ? "" : undefined} onClick={() => (setMode("solid"), pair() && setColour(draft()[0]))}>
                  <Trans>Solid</Trans>
                </button>
                <button
                  data-on={mode() === "gradient" ? "" : undefined}
                  disabled={level() < 3}
                  use:floating={{
                    tooltip: level() < 3 ? { placement: "top", content: t`Unlocks at boost Level 3` } : undefined,
                  }}
                  onClick={() => (setMode("gradient"), setColour(gradient(draft()[0], draft()[1])))}
                >
                  <Symbol size={16}>auto_awesome</Symbol>
                  <Trans>Gradient</Trans>
                </button>
              </div>
            </div>

            {/* live preview, like a chat message */}
            <div class="preview">
              <Avatar src={me()?.animatedAvatarURL} fallback={me()?.username} size={40} />
              <div>
                <strong>
                  <ColouredText colour={colour() ?? undefined}>{editGroup.controls.name.value || t`New role`}</ColouredText>
                </strong>
                <span>{t`wow this looks so cool`}</span>
              </div>
            </div>

            <Show
              when={mode() === "gradient"}
              fallback={
                <div class="swatches">
                  <button
                    class="sw none"
                    data-on={!colour() ? "" : undefined}
                    use:floating={{ tooltip: { placement: "top", content: t`No colour` } }}
                    onClick={() => setColour(null)}
                  >
                    <Symbol size={18}>block</Symbol>
                  </button>
                  <label class="sw custom" use:floating={{ tooltip: { placement: "top", content: t`Custom colour` } }}>
                    <Symbol size={18}>colorize</Symbol>
                    <input
                      type="color"
                      value={colour() && !pair() ? colour()! : "#ffffff"}
                      onInput={(e) => setColour(e.currentTarget.value)}
                    />
                  </label>
                  <For each={SOLID}>
                    {(c) => (
                      <button
                        class="sw"
                        style={{ background: c }}
                        data-on={colour()?.toLowerCase() === c.toLowerCase() ? "" : undefined}
                        onClick={() => setColour(c)}
                      />
                    )}
                  </For>
                </div>
              }
            >
              <div class="gradient">
                <div class="builder" style={{ background: `linear-gradient(90deg, ${draft()[0]}, ${draft()[1]})` }}>
                  <label class="stop" use:floating={{ tooltip: { placement: "top", content: t`Start colour` } }}>
                    <Symbol size={16}>colorize</Symbol>
                    <input type="color" value={draft()[0]} onInput={(e) => setStop(0, e.currentTarget.value)} />
                  </label>
                  <label class="stop" use:floating={{ tooltip: { placement: "top", content: t`End colour` } }}>
                    <Symbol size={16}>colorize</Symbol>
                    <input type="color" value={draft()[1]} onInput={(e) => setStop(1, e.currentTarget.value)} />
                  </label>
                </div>
                <div class="presets">
                  <For each={GRADIENTS}>
                    {(g) => (
                      <button
                        class="preset"
                        style={{ background: `linear-gradient(90deg, ${g[0]}, ${g[1]})` }}
                        data-on={pair()?.[0].toLowerCase() === g[0] && pair()?.[1].toLowerCase() === g[1] ? "" : undefined}
                        onClick={() => {
                          setDraft(g);
                          setColour(gradient(g[0], g[1]));
                        }}
                      >
                        <Symbol size={16}>check</Symbol>
                      </button>
                    )}
                  </For>
                </div>
              </div>
            </Show>
          </div>
        </SettingsCard>

        <Show when={level() < 3}>
          <Callout>
            <span>
              <Symbol size={22}>auto_awesome</Symbol>
            </span>
            <div>
              <strong>
                <Trans>Enhanced role styles</Trans>
              </strong>
              <Trans>Animated gradient role colours unlock when this server reaches boost Level 3.</Trans>{" "}
              <a onClick={() => navigate("boost")}>
                <Trans>See boosts</Trans>
              </a>
            </div>
          </Callout>
        </Show>

        <SettingsSection id="icon" title={<Trans>Role icon</Trans>} description={<Trans>Upload an image or pick an emoji. Members get the icon of their highest role that has one.</Trans>}>
          <SettingsCard>
            <div class="pad">
              <Show when={level() < 1}>
                <Callout>
                  <span>
                    <Symbol size={22}>rocket_launch</Symbol>
                  </span>
                  <div>
                    <strong>
                      <Trans>Role icons</Trans>
                    </strong>
                    <Trans>Role icons unlock when this server reaches boost Level 1.</Trans>{" "}
                    <a onClick={() => navigate("boost")}>
                      <Trans>See boosts</Trans>
                    </a>
                  </div>
                </Callout>
              </Show>

              <input
                ref={iconInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                style={{ display: "none" }}
                onChange={(e) => {
                  pickIcon(e.currentTarget.files?.[0]);
                  e.currentTarget.value = "";
                }}
              />

              <div class="ri-body">
                <button
                  type="button"
                  class="ri-tile"
                  data-has={currentIcon() ? "" : undefined}
                  data-drag={draggingIcon() ? "" : undefined}
                  disabled={iconBusy() || level() < 1}
                  aria-label={t`Upload role icon`}
                  onClick={() => iconInputRef?.click()}
                  onDragOver={(e) => {
                    if (iconBusy() || level() < 1 || !e.dataTransfer?.types.includes("Files")) return;
                    e.preventDefault();
                    setDraggingIcon(true);
                  }}
                  onDragLeave={() => setDraggingIcon(false)}
                  onDrop={(e) => {
                    setDraggingIcon(false);
                    if (iconBusy() || level() < 1) return;
                    e.preventDefault();
                    const file = e.dataTransfer?.files?.[0];
                    if (file) pickIcon(file);
                  }}
                >
                  <Show
                    when={currentIcon()}
                    fallback={<Symbol size={24}>add_photo_alternate</Symbol>}
                  >
                    <RoleIcon serverId={props.context.id} roleId={props.roleId} size={36} />
                  </Show>
                </button>

                <div class="ri-controls">
                  <div class="ri-buttons">
                    <button
                      type="button"
                      class="icon-btn primary"
                      disabled={iconBusy() || level() < 1}
                      onClick={() => iconInputRef?.click()}
                    >
                      <Trans>Upload image</Trans>
                    </button>
                    <button
                      type="button"
                      class="icon-btn"
                      disabled={iconBusy() || level() < 1}
                      onClick={() => setEmojiOpen((v) => !v)}
                    >
                      <Trans>Choose emoji</Trans>
                    </button>
                    <Show when={currentIcon()}>
                      <button
                        type="button"
                        class="icon-btn"
                        disabled={iconBusy() || level() < 1}
                        onClick={() => applyIcon(null)}
                      >
                        <Trans>Remove icon</Trans>
                      </button>
                    </Show>
                  </div>

                  <Show when={iconError()}>
                    <p class="err">{iconError()}</p>
                  </Show>
                  <p class="ri-hint">
                    <Trans>PNG, JPEG, WebP. Automatically resized, up to 24 KB.</Trans>
                  </p>
                </div>
              </div>

              <Show when={emojiOpen() && level() >= 1}>
                <div class="ri-picker">
                  <div class="emoji-grid">
                    <For each={QUICK_EMOJIS}>
                      {(em) => (
                        <button
                          type="button"
                          class="emoji-tile"
                          disabled={iconBusy()}
                          onClick={() => {
                            void applyIcon({ type: "unicode", unicode: em });
                            setEmojiOpen(false);
                          }}
                        >
                          <span style={{ "font-size": "20px" }}>{em}</span>
                        </button>
                      )}
                    </For>
                    <For each={props.context.emojis ?? []}>
                      {(emoji) => (
                        <button
                          type="button"
                          class="emoji-tile"
                          data-on={isSelectedEmoji(emoji.id) ? "" : undefined}
                          disabled={iconBusy()}
                          onClick={() => {
                            void applyIcon({ type: "emoji", emoji: emoji.id });
                            setEmojiOpen(false);
                          }}
                        >
                          <img src={emoji.url} alt={emoji.name} />
                        </button>
                      )}
                    </For>
                  </div>
                  <div class="emoji-input">
                    <input
                      value={unicodeDraft()}
                      placeholder={t`Or paste any emoji…`}
                      onInput={(e) => setUnicodeDraft(e.currentTarget.value)}
                    />
                    <button
                      type="button"
                      class="icon-btn"
                      disabled={iconBusy() || !unicodeDraft().trim()}
                      onClick={() => {
                        void applyIcon({ type: "unicode", unicode: unicodeDraft().trim() });
                        setEmojiOpen(false);
                      }}
                    >
                      <Trans>Set</Trans>
                    </button>
                  </div>
                </div>
              </Show>

              <div class="preview">
                <Avatar src={me()?.animatedAvatarURL} fallback={me()?.username} size={40} />
                <div>
                  <strong style={{ display: "inline-flex", "align-items": "center", gap: "6px" }}>
                    <ColouredText colour={colour() ?? undefined}>{me()?.displayName || me()?.username || editGroup.controls.name.value || t`New role`}</ColouredText>
                    <RoleIcon serverId={props.context.id} roleId={props.roleId} size={18} />
                  </strong>
                  <span><Trans>This is how messages appear</Trans></span>
                </div>
              </div>
            </div>
          </SettingsCard>
        </SettingsSection>

        <SettingsCard>
          <SettingsRow
            icon="format_list_bulleted"
            title={<Trans>Display separately</Trans>}
            description={<Trans>Show members with this role in their own group in the member list.</Trans>}
            control={
              <Toggle
                checked={editGroup.controls.hoist.value}
                onChange={(v) => {
                  editGroup.controls.hoist.setValue(v);
                  editGroup.controls.hoist.markDirty(true);
                }}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="advanced" title={<Trans>Advanced</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="content_copy"
            title={<Trans>Copy role ID</Trans>}
            description={props.roleId}
            chevron
            onClick={() => navigator.clipboard.writeText(props.roleId)}
          />
          <SettingsRow
            icon="delete"
            tone="red"
            title={<span class="danger">{t`Delete role`}</span>}
            description={<Trans>Members lose this role and its permissions. This can't be undone.</Trans>}
            chevron
            onClick={() => openModal({ type: "delete_role", role: role(), cb: () => navigate("roles") })}
          />
        </SettingsCard>
      </SettingsSection>
      </Show>

      {/* kept while you look at another tab, so unsaved changes survive */}
      <div hidden={tab() !== "permissions"}>
      <SettingsSection id="permissions" title={<Trans>Permissions</Trans>} description={<Trans>What members with this role can do.</Trans>}>
        <ChannelPermissionsEditor type="server_role" context={props.context} roleId={props.roleId} />
      </SettingsSection>
      </div>

      <Show when={tab() === "members"}>
        <RoleMembers context={props.context} roleId={props.roleId} />
      </Show>

      <Show when={editGroup.isDirty}>
        <SaveBar>
          <span>
            <Show when={editGroup.errors?.error} fallback={<Trans>Careful, you have unsaved changes!</Trans>}>
              <span class="err">
                <Trans>Couldn't save your changes. Try again.</Trans>
              </span>
            </Show>
          </span>
          <button type="button" class="reset" disabled={editGroup.isPending} onClick={onReset}>
            <Trans>Reset</Trans>
          </button>
          <button type="button" class="save" disabled={editGroup.isPending} onClick={(e) => submit(e as never)}>
            <Show when={editGroup.isPending}>
              <CircularProgress />
            </Show>
            <Trans>Save changes</Trans>
          </button>
        </SaveBar>
      </Show>
    </Page>
  );
}

const Page = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    paddingBottom: "80px",
    "& .pad": { display: "flex", flexDirection: "column", gap: "12px", padding: "16px" },
    "& .tabs": {
      display: "flex",
      gap: "4px",
      marginBottom: "20px",
      borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
    },
    "& .tabs button": {
      padding: "10px 14px",
      marginBottom: "-1px",
      border: "none",
      borderBottom: "2px solid transparent",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { color: "var(--md-sys-color-on-surface)" },
      "&[aria-selected=true]": { color: "var(--md-sys-color-on-surface)", borderBottomColor: "var(--md-sys-color-primary)" },
    },
    "& .label-row": { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" },
    "& .label": { fontSize: "12px", fontWeight: 800, letterSpacing: "0.02em", color: "var(--md-sys-color-on-surface-variant)" },
    "& .modes": {
      display: "flex",
      padding: "3px",
      borderRadius: "10px",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .modes button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      height: "30px",
      padding: "0 12px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _disabled: { opacity: 0.5, cursor: "default" },
    },
    "& .modes button[data-on]": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },

    "& .preview": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "12px 14px",
      borderRadius: "12px",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    },
    "& .preview div": { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
    "& .preview strong": { fontSize: "15px", fontWeight: 700 },
    "& .preview span": { fontSize: "14px" },

    "& .swatches": { display: "flex", flexWrap: "wrap", gap: "8px" },
    "& .sw": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      width: "36px",
      height: "36px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
      transition: "transform 0.12s",
      _hover: { transform: "scale(1.08)" },
    },
    "& .sw[data-on]": { boxShadow: "0 0 0 2px var(--md-sys-color-surface-container), 0 0 0 4px var(--md-sys-color-on-surface)" },
    "& .sw input, & .stop input": { position: "absolute", inset: 0, opacity: 0, cursor: "pointer", width: "100%", height: "100%" },

    "& .gradient": { display: "grid", gridTemplateColumns: "minmax(160px, 200px) 1fr", gap: "12px", "@media (max-width: 640px)": { gridTemplateColumns: "1fr" } },
    "& .builder": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      minHeight: "72px",
      padding: "0 12px",
      borderRadius: "10px",
    },
    "& .stop": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      width: "34px",
      height: "34px",
      borderRadius: "50%",
      cursor: "pointer",
      color: "#fff",
      background: "rgba(0, 0, 0, 0.3)",
      boxShadow: "0 0 0 2px rgba(255, 255, 255, 0.85)",
    },
    "& .presets": { display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: "8px" },
    "& .preset": {
      display: "grid",
      placeItems: "center",
      height: "30px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      color: "transparent",
      transition: "transform 0.12s",
      _hover: { transform: "scale(1.06)" },
    },
    "& .preset[data-on]": { color: "#fff", boxShadow: "0 0 0 2px var(--md-sys-color-surface-container), 0 0 0 4px var(--md-sys-color-on-surface)" },
    "& .danger": { color: "var(--md-sys-color-error)" },
    "& .ri-body": { display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" },
    "& .ri-tile": {
      display: "grid",
      placeItems: "center",
      width: "60px",
      height: "60px",
      flexShrink: 0,
      borderRadius: "14px",
      border: "1.5px dashed color-mix(in srgb, var(--md-sys-color-on-surface) 22%, transparent)",
      background: "var(--md-sys-color-surface-container-high)",
      color: "var(--md-sys-color-on-surface-variant)",
      cursor: "pointer",
      transition: "border-color 0.14s, background 0.14s",
      _hover: { borderColor: "var(--md-sys-color-primary)" },
      "&[data-has]": { borderStyle: "solid", borderColor: "color-mix(in srgb, var(--md-sys-color-on-surface) 14%, transparent)" },
      "&[data-drag]": { borderColor: "var(--md-sys-color-primary)", background: "color-mix(in srgb, var(--md-sys-color-primary) 12%, transparent)" },
      "&:disabled": { opacity: 0.5, cursor: "default" },
    },
    "& .ri-controls": { display: "flex", flexDirection: "column", gap: "6px", flex: 1, minWidth: "200px" },
    "& .ri-buttons": { display: "flex", flexWrap: "wrap", gap: "8px" },
    "& .ri-hint": { margin: 0, fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .ri-picker": {
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      padding: "12px",
      borderRadius: "12px",
      background: "var(--md-sys-color-surface-container)",
      border: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    },
    "& .icon-btn": {
      height: "34px",
      padding: "0 14px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .icon-btn.primary": {
      color: "#fff",
      background: "var(--md-sys-color-primary)",
      _hover: { filter: "brightness(1.08)" },
    },
    "& .icon-btn:disabled": { opacity: 0.5, cursor: "default" },
    "& .emoji-input": { display: "flex", gap: "8px" },
    "& .emoji-input input": { flex: "1", height: "34px", padding: "0 12px", border: "none", borderRadius: "8px", background: "var(--md-sys-color-surface-container-high)", color: "var(--md-sys-color-on-surface)", font: "inherit", fontSize: "14px" },
    "& .emoji-grid": { display: "flex", flexWrap: "wrap", gap: "6px" },
    "& .emoji-tile": { display: "grid", placeItems: "center", width: "36px", height: "36px", border: "none", borderRadius: "10px", cursor: "pointer", background: "var(--md-sys-color-surface-container-high)", _hover: { background: "var(--md-sys-color-surface-container-highest)" } },
    "& .emoji-tile[data-on]": { boxShadow: "0 0 0 2px var(--md-sys-color-primary)" },
    "& .emoji-tile img": { width: "24px", height: "24px", objectFit: "contain" },
    "& .err": { margin: 0, color: "var(--md-sys-color-error)", fontSize: "13px" },
  },
});
