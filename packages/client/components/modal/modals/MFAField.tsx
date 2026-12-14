import { createFormControl } from "solid-forms";
import { onMount } from "solid-js";

import { styled } from "styled-system/jsx";

type FormControl = ReturnType<typeof createFormControl<string>>;

/**
 * Text field that fits our dialogs (the stock one overflowed the card)
 */
export function Field(props: {
  control: FormControl;
  type: "text" | "password";
  label: string;
  autocomplete: string;
  code?: boolean;
  onComplete?: () => void;
}) {
  let input: HTMLInputElement | undefined;
  onMount(() => queueMicrotask(() => input?.focus()));

  return (
    <FieldBox data-code={props.code ? "" : undefined}>
      <label>
        <span>{props.label}</span>
        <input
          ref={input}
          type={props.type}
          value={props.control.value}
          autocomplete={props.autocomplete}
          inputmode={props.code ? "numeric" : undefined}
          maxLength={props.code ? 6 : undefined}
          placeholder={props.code ? "••••••" : undefined}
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
      </label>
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
    "& input": {
      width: "100%",
      height: "44px",
      padding: "0 14px",
      border: "none",
      outline: "none",
      borderRadius: "10px",
      font: "inherit",
      fontSize: "15px",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow:
        "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      transition: "box-shadow 120ms",
    },
    "& input:focus": {
      boxShadow:
        "inset 0 0 0 2px color-mix(in srgb, var(--md-sys-color-primary) 70%, transparent)",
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
