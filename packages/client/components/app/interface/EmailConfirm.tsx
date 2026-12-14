import { JSX, Show, createEffect, on } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { emailConfirmed, refreshEmailConfirm } from "@revolt/common/lib/emailConfirm";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/** Opens the code dialog */
export function useConfirmEmail() {
  const { openModal } = useModals();
  return () => openModal({ type: "confirm_email" });
}

/**
 * Bar along the top while the email is unconfirmed:
 * "Hey name, please confirm your email address. [Enter code]"
 */
export function EmailConfirmBar() {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const open = useConfirmEmail();

  createEffect(
    on(
      () => client()?.user?.id,
      (id) => {
        if (id) void refreshEmailConfirm(state.auth.getSession()?.token);
      },
    ),
  );

  return (
    <Show when={!emailConfirmed()}>
      <Bar role="status">
        <span>{t`Hey ${client()?.user?.displayName ?? client()?.user?.username ?? ""}, please confirm your email address.`}</span>
        <button type="button" onClick={open}>
          <Trans>Enter code</Trans>
        </button>
      </Bar>
    </Show>
  );
}

/**
 * Stand-in for something locked until the email is confirmed.
 * `variant` "panel" (dialogs), "callout" (settings) or "bar" (message box).
 */
export function EmailGate(props: { title?: JSX.Element; description: JSX.Element; variant?: "panel" | "callout" | "bar" }) {
  const open = useConfirmEmail();
  const variant = () => props.variant ?? "panel";
  return (
    <Gate data-variant={variant()}>
      <span class="icon">
        <Symbol size={variant() === "panel" ? 30 : 20} fill={variant() !== "callout"}>
          {variant() === "callout" ? "warning" : "mail"}
        </Symbol>
      </span>
      <div class="text">
        <Show when={props.title}>
          <strong>{props.title}</strong>
        </Show>
        <span>{props.description}</span>
      </div>
      <button type="button" onClick={open}>
        <Trans>Enter code</Trans>
      </button>
    </Gate>
  );
}

/** Wraps something that needs a confirmed email; shows the gate otherwise */
export function RequireConfirmedEmail(props: {
  children: JSX.Element;
  title?: JSX.Element;
  description: JSX.Element;
  variant?: "panel" | "callout" | "bar";
}) {
  return (
    <Show when={emailConfirmed()} fallback={<EmailGate title={props.title} description={props.description} variant={props.variant} />}>
      {props.children}
    </Show>
  );
}

const Bar = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "14px",
    padding: "6px 16px",
    fontSize: "14px",
    fontWeight: 600,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-highest)",
    borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-outline) 25%, transparent)",

    "& button": {
      all: "unset",
      cursor: "pointer",
      padding: "5px 16px",
      borderRadius: "999px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
  },
});

const Gate = styled("div", {
  base: {
    display: "flex",
    gap: "14px",
    color: "var(--md-sys-color-on-surface)",

    "& .icon": { color: "var(--md-sys-color-on-surface-variant)", display: "flex" },
    "& .text": { display: "flex", flexDirection: "column", gap: "4px" },
    "& .text span": { color: "var(--md-sys-color-on-surface-variant)" },
    "& button": {
      all: "unset",
      cursor: "pointer",
      alignSelf: "center",
      padding: "10px 18px",
      borderRadius: "12px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      whiteSpace: "nowrap",
    },

    '&[data-variant="panel"]': {
      flexDirection: "column",
      alignItems: "center",
      textAlign: "center",
      padding: "24px 8px",
      "& .icon": {
        width: "64px",
        height: "64px",
        borderRadius: "20px",
        justifyContent: "center",
        alignItems: "center",
        background: "var(--md-sys-color-surface-container-highest)",
      },
      "& strong": { fontSize: "20px" },
      "& .text": { alignItems: "center" },
    },
    '&[data-variant="callout"]': {
      padding: "14px 16px",
      borderRadius: "14px",
      borderLeft: "4px solid #fbbf24",
      background: "var(--md-sys-color-surface-container)",
      alignItems: "flex-start",
      flexWrap: "wrap",
      "& .icon": { color: "#fbbf24" },
      "& .text": { flex: 1, minWidth: "220px" },
      "& button": { alignSelf: "flex-start", marginLeft: "34px" },
    },
    '&[data-variant="bar"]': {
      alignItems: "center",
      padding: "12px 14px",
      margin: "0 16px 12px",
      borderRadius: "16px",
      background: "var(--md-sys-color-surface-container)",
      border: "1px solid color-mix(in srgb, var(--md-sys-color-outline) 25%, transparent)",
      "& .text": { flex: 1 },
    },
  },
});
