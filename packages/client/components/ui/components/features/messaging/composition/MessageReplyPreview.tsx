import { Show } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { Message } from "stoat.js";
import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { MessageReply } from "../elements";

interface Props {
  /**
   * Message to display
   */
  message?: Message;

  /**
   * Whether we are mentioning this message
   */
  mention: boolean;

  /**
   * Whether this is our own message and we should hide mention option
   */
  self: boolean;

  /**
   * Toggle the mention
   */
  toggle: () => void;

  /**
   * Dismiss the mention
   */
  dismiss: () => void;
}

/**
 * Bar tucked behind the top edge of the chat box, so the two read as one piece
 */
const Base = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    minWidth: 0,
    flexShrink: 0,
    userSelect: "none",

    // the chat box's rounded corners lie over the extra 12px at the bottom
    marginBlockEnd: "-12px",
    padding: "5px 8px 17px 14px",
    borderRadius: "12px 12px 0 0",

    fontSize: "13px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
    animation: "gangioFadeUp 0.16s ease-out",

    // several replies stack; only the lowest one goes behind the box
    "&:has(+ [data-reply-bar])": { marginBlockEnd: 0, paddingBlockEnd: "5px" },
    "[data-reply-bar] + &": { borderRadius: 0 },

    "& .lead": { display: "inline-flex", alignItems: "center", gap: "8px", flexShrink: 0, fontWeight: 500 },
    "& .message": { flex: 1, minWidth: 0, display: "flex", fontSize: "13px", opacity: 0.95 },
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
      height: "26px",
      minWidth: "26px",
      padding: 0,
      gap: "4px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "12px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "color 0.15s, background 0.15s",
    },
    "& button:is(:hover, :focus-visible)": {
      color: "var(--md-sys-color-on-surface)",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)",
    },
    "& .mention": { padding: "0 8px" },
    "& .mention[aria-pressed=true]": { color: "var(--md-sys-color-primary)" },
  },
});

/**
 * Preview of message reply
 */
export function MessageReplyPreview(props: Props) {
  const { t } = useLingui();
  return (
    <Base data-reply-bar="">
      <span class="lead">
        <Symbol size={16}>reply</Symbol>
        <Trans>Replying to</Trans>
      </span>
      <div class="message">
        <MessageReply message={props.message} noDecorations />
      </div>
      <Show when={!props.self && !props.message?.systemMessage}>
        <button type="button" class="mention" aria-pressed={props.mention} onClick={() => props.toggle()}>
          <Symbol size={16}>alternate_email</Symbol>
          <Show when={props.mention} fallback={<Trans>Off</Trans>}>
            <Trans>On</Trans>
          </Show>
        </button>
      </Show>
      <button type="button" aria-label={t`Cancel`} onClick={() => props.dismiss()}>
        <Symbol size={18}>close</Symbol>
      </button>
    </Base>
  );
}
