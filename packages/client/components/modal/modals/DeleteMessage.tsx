import { Show } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useMutation } from "@tanstack/solid-query";
import { styled } from "styled-system/jsx";

import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

/**
 * Asks before deleting a message, showing which one
 */
export function DeleteMessageModal(
  props: DialogProps & Modals & { type: "delete_message" },
) {
  const { t } = useLingui();
  const { showError } = useModals();

  const deleteMessage = useMutation(() => ({
    mutationFn: () => props.message.delete(),
    onSuccess: () => props.onClose(),
    onError: showError,
  }));

  const author = () => props.message.masquerade?.name ?? props.message.author?.displayName ?? t`Someone`;
  const avatar = () => props.message.animatedAvatarURL;
  const files = () => props.message.attachments?.length ?? 0;

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0} minWidth={420}>
      <Wrap>
        <span class="icon">
          <Symbol size={26}>delete</Symbol>
        </span>
        <h2>
          <Trans>Delete message?</Trans>
        </h2>
        <p>
          <Trans>It will be gone for everyone. This can't be undone.</Trans>
        </p>

        <div class="preview">
          <Show when={avatar()} fallback={<span class="av blank" />}>
            <img class="av" src={avatar()} alt="" />
          </Show>
          <div class="txt">
            <strong>{author()}</strong>
            <span>
              <Show
                when={props.message.content}
                fallback={
                  <i>
                    <Show when={files()} fallback={<Trans>Empty message</Trans>}>
                      <Symbol size={15}>attach_file</Symbol>
                      {files() === 1 ? t`1 attachment` : t`${files()} attachments`}
                    </Show>
                  </i>
                }
              >
                {props.message.content}
              </Show>
            </span>
          </div>
        </div>

        <span class="tip">
          <Symbol size={15}>lightbulb</Symbol>
          <Trans>Hold Shift when you press delete to skip this.</Trans>
        </span>

        <div class="row">
          <button class="ghost" onClick={props.onClose} disabled={deleteMessage.isPending}>
            <Trans>Cancel</Trans>
          </button>
          <button class="danger" onClick={() => deleteMessage.mutate()} disabled={deleteMessage.isPending}>
            <Show when={deleteMessage.isPending} fallback={<Trans>Delete</Trans>}>
              <Trans>Deleting…</Trans>
            </Show>
          </button>
        </div>
      </Wrap>
    </Dialog>
  );
}

const Wrap = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    width: "min(420px, 92vw)",
    padding: "26px 24px 22px",
    textAlign: "center",
    color: "var(--md-sys-color-on-surface)",
    "& .icon": {
      display: "grid",
      placeItems: "center",
      width: "56px",
      height: "56px",
      marginBottom: "4px",
      borderRadius: "18px",
      color: "#e5484d",
      background: "color-mix(in srgb, #e5484d 14%, transparent)",
      animation: "gangioPopIn 0.35s cubic-bezier(.2,.9,.3,1.1)",
    },
    "& h2": { margin: 0, fontSize: "20px", fontWeight: 800 },
    "& p": { margin: 0, fontSize: "14px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .preview": {
      display: "flex",
      alignItems: "flex-start",
      gap: "10px",
      width: "100%",
      marginTop: "10px",
      padding: "12px",
      borderRadius: "14px",
      textAlign: "left",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 3px 0 0 #e5484d",
    },
    "& .av": { flex: "none", width: "34px", height: "34px", borderRadius: "50%", objectFit: "cover" },
    "& .av.blank": { background: "var(--md-sys-color-surface-container-highest)" },
    "& .txt": { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
    "& .txt strong": { fontSize: "14px", fontWeight: 700 },
    "& .txt > span": {
      lineClamp: 3,
      fontSize: "14px",
      wordBreak: "break-word",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .txt i": { display: "inline-flex", alignItems: "center", gap: "4px", fontStyle: "normal" },
    "& .tip": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      marginTop: "4px",
      fontSize: "12.5px",
      color: "var(--md-sys-color-outline)",
    },
    "& .row": { display: "flex", gap: "10px", width: "100%", marginTop: "10px" },
    "& .row button": {
      flex: 1,
      height: "44px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14.5px",
      fontWeight: 700,
      transition: "filter 0.15s, transform 0.12s, background 0.15s",
      "&:active:not(:disabled)": { transform: "scale(0.97)" },
      _disabled: { opacity: 0.6, cursor: "default" },
    },
    "& .ghost": {
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      "&:hover:not(:disabled)": {
        background: "color-mix(in srgb, var(--md-sys-color-on-surface) 14%, var(--md-sys-color-surface-container-highest))",
      },
    },
    "& .danger": { color: "#fff", background: "#e5484d", "&:hover:not(:disabled)": { filter: "brightness(1.08)" } },
  },
});
