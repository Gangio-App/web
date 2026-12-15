import { Show, createSignal, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { API } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import { Avatar, Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

import { Sheet, SheetHead } from "./Sheet";

const MAX_NICK = 32;

/**
 * Modal to update the user's server identity: a server avatar and nickname,
 * with a live preview of how it looks in chat and the member list
 */
export function ServerIdentityModal(props: DialogProps & Modals & { type: "server_identity" }) {
  const { t } = useLingui();
  const client = useClient();
  const { showError } = useModals();

  const user = () => props.member.user;
  // eslint-disable-next-line solid/reactivity
  const [nick, setNick] = createSignal(props.member.nickname ?? "");
  /** undefined: keep as is, null: remove, File: upload */
  const [avatar, setAvatar] = createSignal<File | null>();
  const [preview, setPreview] = createSignal<string>();
  const [busy, setBusy] = createSignal(false);
  onCleanup(() => preview() && URL.revokeObjectURL(preview()!));

  let file!: HTMLInputElement;

  const hasServerAvatar = () => (avatar() === undefined ? !!props.member.avatar : avatar() !== null);
  const shownAvatar = () =>
    preview() ??
    (avatar() === null || !props.member.avatar ? user()?.animatedAvatarURL : props.member.animatedAvatarURL);
  const shownName = () => nick().trim() || user()?.displayName || "";
  const dirty = () => avatar() !== undefined || nick().trim() !== (props.member.nickname ?? "");

  function pick(f?: File) {
    if (!f || !f.type.startsWith("image/")) return;
    if (preview()) URL.revokeObjectURL(preview()!);
    setAvatar(f);
    setPreview(URL.createObjectURL(f));
  }

  function removeAvatar() {
    if (preview()) URL.revokeObjectURL(preview()!);
    setPreview();
    setAvatar(props.member.avatar ? null : undefined);
  }

  async function save() {
    setBusy(true);
    try {
      const changes: API.DataMemberEdit = { remove: [] };
      const n = nick().trim();
      if (n !== (props.member.nickname ?? "")) {
        if (n) changes.nickname = n;
        else changes.remove!.push("Nickname");
      }
      const a = avatar();
      if (a === null) changes.remove!.push("Avatar");
      else if (a) changes.avatar = await client().uploadFile("avatars", a, CONFIGURATION.DEFAULT_MEDIA_URL);
      await props.member.edit(changes);
      props.onClose();
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }

  const serverName = () => props.member.server?.name ?? "";

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0} minWidth={460}>
      <Sheet>
        <SheetHead
          art={
            <Avatar
              size={48}
              shape="rounded-square"
              src={props.member.server?.animatedIconURL}
              fallback={serverName()}
            />
          }
          title={<Trans>Your identity on {serverName()}</Trans>}
          sub={<Trans>Only this server sees these. Everywhere else you stay you.</Trans>}
          onClose={props.onClose}
        />

        <Edit>
          {/* avatar: click or drop an image */}
          <div class="pic">
            <button
              type="button"
              class="drop"
              aria-label={t`Change server avatar`}
              use:floating={{ tooltip: { placement: "top", content: t`Change server avatar` } }}
              onClick={() => file.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                pick(e.dataTransfer?.files[0]);
              }}
            >
              <Show when={shownAvatar()} keyed>
                {(src) => <img src={src} alt="" />}
              </Show>
              <span class="over">
                <Symbol size={22}>photo_camera</Symbol>
              </span>
            </button>
            <input
              ref={file}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                pick(e.currentTarget.files?.[0]);
                e.currentTarget.value = "";
              }}
            />
            <Show when={hasServerAvatar()}>
              <button
                type="button"
                class="rm"
                aria-label={t`Use my main avatar`}
                use:floating={{ tooltip: { placement: "bottom", content: t`Use my main avatar` } }}
                onClick={removeAvatar}
              >
                <Symbol size={16}>close</Symbol>
              </button>
            </Show>
          </div>

          <div class="nick">
            <span class="label">
              <Trans>Nickname</Trans>
              <small data-near={nick().length > MAX_NICK - 6 ? "" : undefined}>
                {nick().length}/{MAX_NICK}
              </small>
            </span>
            <label class="field">
              <Symbol size={18}>badge</Symbol>
              <input
                value={nick()}
                maxLength={MAX_NICK}
                placeholder={user()?.displayName}
                onInput={(e) => setNick(e.currentTarget.value)}
                onKeyDown={(e) => e.key === "Enter" && dirty() && !busy() && save()}
              />
              <Show when={nick()}>
                <button
                  type="button"
                  class="reset"
                  aria-label={t`Clear nickname`}
                  use:floating={{ tooltip: { placement: "top", content: t`Clear nickname` } }}
                  onClick={() => setNick("")}
                >
                  <Symbol size={16}>close</Symbol>
                </button>
              </Show>
            </label>
          </div>
        </Edit>

        <span class="label">
          <Trans>Preview</Trans>
        </span>
        <Preview>
          <div class="msg">
            <Avatar size={38} src={shownAvatar()} fallback={shownName()} />
            <div>
              <strong>{shownName()}</strong>
              <span>
                <Trans>hey, new look on this server</Trans>
              </span>
            </div>
          </div>
          <div class="row">
            <Avatar size={30} src={shownAvatar()} fallback={shownName()} />
            <strong>{shownName()}</strong>
            <Show when={nick().trim()}>
              <span class="real">{user()?.username}</span>
            </Show>
          </div>
        </Preview>

        <div class="foot">
          <button type="button" class="ghost" onClick={props.onClose}>
            <Trans>Cancel</Trans>
          </button>
          <button type="button" class="primary" disabled={!dirty() || busy()} onClick={save}>
            <Show when={busy()} fallback={<Symbol size={18}>check</Symbol>}>
              <i class="spin" />
            </Show>
            <Trans>Save</Trans>
          </button>
        </div>
      </Sheet>
    </Dialog>
  );
}

const Edit = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-end",
    gap: "18px",
    "& .pic": { position: "relative", flexShrink: 0 },
    "& .drop": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      width: "92px",
      height: "92px",
      padding: 0,
      overflow: "hidden",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      background: "var(--md-sys-color-surface-container-highest)",
      boxShadow: "0 0 0 3px var(--md-sys-color-surface-container), 0 0 0 5px color-mix(in srgb, var(--md-sys-color-primary) 45%, transparent)",
      transition: "transform 0.25s cubic-bezier(.34,1.56,.64,1), box-shadow 0.2s",
      _hover: {
        transform: "scale(1.04)",
        boxShadow: "0 0 0 3px var(--md-sys-color-surface-container), 0 0 0 5px var(--md-sys-color-primary)",
      },
      "&:active": { transform: "scale(0.97)" },
    },
    "& .drop img": { width: "100%", height: "100%", objectFit: "cover", animation: "gangioPopIn 0.3s ease-out" },
    "& .over": {
      position: "absolute",
      inset: 0,
      display: "grid",
      placeItems: "center",
      color: "#fff",
      background: "rgba(0, 0, 0, 0.5)",
      opacity: 0,
      transition: "opacity 0.15s",
    },
    "& .drop:hover .over, & .drop:focus-visible .over": { opacity: 1 },
    "& .rm": {
      position: "absolute",
      top: "0",
      right: "0",
      display: "grid",
      placeItems: "center",
      width: "26px",
      height: "26px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      boxShadow: "0 0 0 3px var(--md-sys-color-surface-container)",
      animation: "gangioPopIn 0.25s ease-out",
      transition: "transform 0.2s cubic-bezier(.34,1.56,.64,1), background 0.15s, color 0.15s",
      _hover: { transform: "rotate(90deg)", color: "#fff", background: "#e5484d" },
    },
    "& .nick": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "16px" },
    "& small[data-near]": { color: "#f59e0b" },
    "& .reset": {
      display: "grid",
      placeItems: "center",
      width: "26px",
      height: "26px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
      animation: "gangioPopIn 0.2s ease-out",
      transition: "transform 0.2s cubic-bezier(.34,1.56,.64,1)",
      _hover: { transform: "rotate(90deg)" },
    },
  },
});

const Preview = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    padding: "8px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container-low)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    "& .msg": { display: "flex", gap: "12px", padding: "8px" },
    "& .msg > div": { display: "flex", flexDirection: "column", minWidth: 0, fontSize: "14px" },
    "& .msg strong, & .row strong": { fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .msg span": { color: "var(--md-sys-color-on-surface-variant)" },
    "& .row": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "6px 8px",
      borderRadius: "10px",
      fontSize: "14px",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 5%, transparent)",
    },
    "& .real": { fontSize: "12px", color: "var(--md-sys-color-outline)" },
  },
});
