import { JSX, Show } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";

import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * Shared layout for the "create channel" and "create category" modals:
 * icon tile + title, content, and a footer with Cancel / Create.
 */
export function CreateSheet(props: {
  icon: string;
  title: JSX.Element;
  subtitle: JSX.Element;
  children: JSX.Element;
  submitText: JSX.Element;
  /** Cancel button text; pass null to hide it */
  cancelText?: JSX.Element | null;
  canSubmit: boolean;
  busy?: boolean;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  return (
    <Sheet
      onSubmit={(event) => {
        event.preventDefault();
        if (props.canSubmit && !props.busy) props.onSubmit();
      }}
    >
      <header>
        <span class="tile">
          <Symbol size={24}>{props.icon}</Symbol>
        </span>
        <div>
          <h2>{props.title}</h2>
          <p>{props.subtitle}</p>
        </div>
        <button type="button" class="x" onClick={props.onCancel} aria-label="Close">
          <Symbol size={20}>close</Symbol>
        </button>
      </header>

      <div class="body">{props.children}</div>

      <footer>
        <Show when={props.cancelText !== null}>
          <button type="button" class="ghost" onClick={props.onCancel}>
            {props.cancelText ?? <Trans>Cancel</Trans>}
          </button>
        </Show>
        <button type="submit" class="go" disabled={!props.canSubmit || props.busy}>
          <Show when={props.busy} fallback={props.submitText}>
            <Symbol size={18}>progress_activity</Symbol>
          </Show>
        </button>
      </footer>
    </Sheet>
  );
}


/**
 * Small uppercase label above a group of fields
 */
export const FieldLabel = styled("div", {
  base: {
    margin: "0 2px 8px",
    fontSize: "11px",
    fontWeight: 800,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "var(--md-sys-color-outline)",
  },
});

/**
 * Text input with a leading icon
 */
export const NameField = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "46px",
    padding: "0 14px",
    borderRadius: "14px",
    cursor: "text",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-highest)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    transition: "box-shadow 0.15s",
    "&:focus-within": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      font: "inherit",
      fontSize: "15px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      "&::placeholder": { color: "var(--md-sys-color-on-surface-variant)", opacity: 0.6, fontWeight: 500 },
    },
    "& .count": { fontSize: "12px", fontVariantNumeric: "tabular-nums", opacity: 0.6 },
  },
});

/**
 * Big selectable card (radio)
 */
export const Choice = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    width: "100%",
    padding: "12px 14px",
    border: "none",
    borderRadius: "14px",
    cursor: "pointer",
    textAlign: "start",
    font: "inherit",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-highest)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    transition: "box-shadow 0.15s, background 0.15s, transform 0.15s",
    _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 9%, var(--md-sys-color-surface-container-highest))" },
    _active: { transform: "scale(0.99)" },

    "& .tile": {
      display: "grid",
      placeItems: "center",
      width: "40px",
      height: "40px",
      flexShrink: 0,
      borderRadius: "12px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "color 0.15s, background 0.15s",
    },
    "& .text": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
    "& .text b": { fontSize: "14px", fontWeight: 700 },
    "& .text span": { fontSize: "12.5px", lineHeight: 1.35, color: "var(--md-sys-color-on-surface-variant)" },
    "& .dot": {
      width: "18px",
      height: "18px",
      flexShrink: 0,
      borderRadius: "50%",
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-outline)",
      transition: "box-shadow 0.15s",
    },

    "&[data-on]": {
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)",
      "& .tile": {
        color: "var(--md-sys-color-on-primary)",
        background: "var(--md-sys-color-primary)",
      },
      "& .dot": { boxShadow: "inset 0 0 0 5px var(--md-sys-color-primary)" },
    },
  },
});

/**
 * Small pill (category picker)
 */
export const Chip = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    maxWidth: "100%",
    height: "32px",
    padding: "0 12px",
    border: "none",
    borderRadius: "999px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "13px",
    fontWeight: 600,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-highest)",
    transition: "background 0.15s, color 0.15s",
    _hover: { color: "var(--md-sys-color-on-surface)" },
    "&[data-on]": {
      color: "var(--md-sys-color-on-primary-container)",
      background: "var(--md-sys-color-primary-container)",
    },
  },
});

const Sheet = styled("form", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "20px",
    width: "min(440px, calc(100vw - 48px))",

    "& header": {
      display: "flex",
      alignItems: "center",
      gap: "14px",
      "& .tile": {
        display: "grid",
        placeItems: "center",
        width: "48px",
        height: "48px",
        flexShrink: 0,
        borderRadius: "16px",
        color: "var(--md-sys-color-on-primary-container)",
        background: "var(--md-sys-color-primary-container)",
      },
      "& > div": { flex: 1, minWidth: 0 },
      "& h2": { margin: 0, fontSize: "20px", fontWeight: 800, color: "var(--md-sys-color-on-surface)" },
      "& p": { margin: "2px 0 0", fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
      "& .x": {
        alignSelf: "flex-start",
        display: "grid",
        placeItems: "center",
        width: "32px",
        height: "32px",
        border: "none",
        borderRadius: "50%",
        cursor: "pointer",
        color: "var(--md-sys-color-on-surface-variant)",
        background: "transparent",
        _hover: { background: "var(--md-sys-color-surface-container-highest)" },
      },
    },

    "& .body": { display: "flex", flexDirection: "column", gap: "18px" },

    "& footer": {
      display: "flex",
      justifyContent: "flex-end",
      gap: "8px",
      "& button": {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        minWidth: "96px",
        height: "42px",
        padding: "0 20px",
        border: "none",
        borderRadius: "999px",
        cursor: "pointer",
        font: "inherit",
        fontSize: "14px",
        fontWeight: 700,
        transition: "filter 0.15s, opacity 0.15s, background 0.15s",
      },
      "& .ghost": {
        color: "var(--md-sys-color-on-surface)",
        background: "transparent",
        _hover: { background: "var(--md-sys-color-surface-container-highest)" },
      },
      "& .go": {
        color: "#fff",
        background: "#10b981",
        _hover: { filter: "brightness(1.08)" },
        _disabled: { opacity: 0.4, cursor: "default", filter: "none" },
        "& span": { animation: "spin 1s linear infinite" },
      },
    },
  },
});
