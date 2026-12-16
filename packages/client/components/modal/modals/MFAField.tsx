import { createFormControl } from "solid-forms";
import { JSX, Show, createSignal, onMount } from "solid-js";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { styled } from "styled-system/jsx";

type FormControl = ReturnType<typeof createFormControl<string>>;

/**
 * Text field that fits our dialogs (the stock one overflowed the card)
 */
export function Field(props: {
  control: FormControl;
  type: "text" | "password" | "email";
  label: string;
  autocomplete: string;
  code?: boolean;
  onComplete?: () => void;
  /** Focus it when the dialog opens (default true) */
  focus?: boolean;
  placeholder?: string;
  /** Text inside the box, after the input (e.g. #0503) */
  suffix?: JSX.Element;
  /** Small line under the box */
  hint?: JSX.Element;
}) {
  let input: HTMLInputElement | undefined;
  onMount(() => props.focus !== false && queueMicrotask(() => input?.focus()));
  const [shown, setShown] = createSignal(false);

  return (
    <FieldBox data-code={props.code ? "" : undefined}>
      <label>
        <span>{props.label}</span>
        <div class="box">
        <input
          ref={input}
          type={props.type === "password" && shown() ? "text" : props.type}
          value={props.control.value}
          autocomplete={props.autocomplete}
          inputmode={props.code ? "numeric" : undefined}
          maxLength={props.code ? 6 : undefined}
          placeholder={props.code ? "••••••" : props.placeholder}
          spellcheck={false}
          onInput={(e) => {
            let value = e.currentTarget.value;
            if (props.code) {
              value = value.replace(/\D/g, "").slice(0, 6);
              e.currentTarget.value = value;
            }
            props.control.setValue(value);
            if (props.code && value.length === 6) props.onComplete?.();
          }}
        />
        <Show when={props.suffix}>
          <em class="suffix">{props.suffix}</em>
        </Show>
        <Show when={props.type === "password"}>
          <button
            type="button"
            class="eye"
            aria-label={shown() ? "Hide" : "Show"}
            onClick={(e) => {
              e.preventDefault();
              setShown((v) => !v);
            }}
          >
            <Symbol size={20}>{shown() ? "visibility_off" : "visibility"}</Symbol>
          </button>
        </Show>
        </div>
      </label>
      <Show when={props.hint}>
        <small class="hint">{props.hint}</small>
      </Show>
    </FieldBox>
  );
}

const FieldBox = styled("div", {
  base: {
    "& label": { display: "flex", flexDirection: "column", gap: "6px" },
    "& span": {
      fontSize: "12px",
      fontWeight: 800,
      letterSpacing: "0.02em",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    // the box carries the border, so the suffix and eye sit inside it
    "& .box": {
      display: "flex",
      alignItems: "center",
      borderRadius: "10px",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow:
        "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      transition: "box-shadow 120ms",
    },
    "& .box:focus-within": {
      boxShadow:
        "inset 0 0 0 2px color-mix(in srgb, var(--md-sys-color-primary) 70%, transparent)",
    },
    "& input": {
      flex: 1,
      minWidth: 0,
      width: "100%",
      height: "44px",
      padding: "0 14px",
      border: "none",
      outline: "none",
      font: "inherit",
      fontSize: "15px",
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
    },
    "& .suffix": {
      flexShrink: 0,
      paddingRight: "14px",
      fontStyle: "normal",
      fontSize: "14px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .eye": {
      flexShrink: 0,
      display: "grid",
      placeItems: "center",
      width: "40px",
      height: "40px",
      marginRight: "2px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { color: "var(--md-sys-color-on-surface)" },
    },
    "& .hint": {
      display: "block",
      marginTop: "6px",
      fontSize: "12px",
      lineHeight: 1.45,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "&[data-code] input": {
      height: "56px",
      textAlign: "center",
      fontSize: "26px",
      fontWeight: 700,
      letterSpacing: "0.5em",
      paddingLeft: "calc(14px + 0.5em)",
      fontVariantNumeric: "tabular-nums",
    },
  },
});

/**
 * The card the account dialogs (username, email, password) use: a header
 * with an icon and a line of help, then the fields
 */
export const AccountCard = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    "& .head": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "14px 16px",
      borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
    },
    "& .icon": {
      flexShrink: 0,
      display: "grid",
      placeItems: "center",
      width: "38px",
      height: "38px",
      borderRadius: "12px",
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
    "& .text": { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
    "& .text strong": { fontSize: "14px", fontWeight: 700 },
    "& .text span": { fontSize: "12.5px", lineHeight: 1.45, color: "var(--md-sys-color-on-surface-variant)" },
    "& .body": { display: "flex", flexDirection: "column", gap: "14px", padding: "16px" },
  },
});
