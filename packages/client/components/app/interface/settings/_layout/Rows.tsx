import { For, JSX, Show } from "solid-js";

import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * Rounded group of settings rows
 */
export const SettingsCard = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 5%, transparent)",
    "& > * + *": { borderTop: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)" },
  },
});

/**
 * One setting: icon, title and description on the left, a control on the right.
 * `below` puts a wider control (options, lists) under the text.
 */
export function SettingsRow(props: {
  icon?: string;
  tone?: "green" | "blue" | "purple" | "amber" | "red";
  title: JSX.Element;
  description?: JSX.Element;
  control?: JSX.Element;
  below?: JSX.Element;
  onClick?: () => void;
  chevron?: boolean;
}) {
  return (
    <Row data-clickable={props.onClick ? "" : undefined} onClick={props.onClick}>
      <div class="main">
        <Show when={props.icon}>
          <span class="icon" data-tone={props.tone ?? "green"}>
            <Symbol size={20}>{props.icon!}</Symbol>
          </span>
        </Show>
        <div class="text">
          <strong>{props.title}</strong>
          <Show when={props.description}>
            <span>{props.description}</span>
          </Show>
        </div>
        <Show when={props.control}>
          <div class="control" onClick={(e) => e.stopPropagation()}>
            {props.control}
          </div>
        </Show>
        <Show when={props.chevron}>
          <Symbol size={20}>chevron_right</Symbol>
        </Show>
      </div>
      <Show when={props.below}>
        <div class="below">{props.below}</div>
      </Show>
    </Row>
  );
}

const Row = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "14px 16px",
    color: "var(--md-sys-color-on-surface)",
    transition: "background 0.12s",
    "&[data-clickable]": {
      cursor: "pointer",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 4%, transparent)" },
    },
    "& .main": { display: "flex", alignItems: "center", gap: "14px", minWidth: 0 },
    "& .icon": {
      flexShrink: 0,
      display: "grid",
      placeItems: "center",
      width: "38px",
      height: "38px",
      borderRadius: "12px",
    },
    "& span.icon": { color: "var(--md-sys-color-on-surface-variant)", background: "var(--md-sys-color-surface-container-high)" },
    "& .text": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "3px" },
    "& .text strong": { fontSize: "14px", fontWeight: 700 },
    "& .text span": { fontSize: "12.5px", lineHeight: 1.45, color: "var(--md-sys-color-on-surface-variant)" },
    "& .control": { flexShrink: 0, display: "flex", alignItems: "center", gap: "8px" },
    "& .below": { paddingLeft: "52px" },
    "@media (max-width: 768px)": {
      "& .below": { paddingLeft: 0 },
      // a wide control (a dropdown) goes under the text instead of squeezing it
      "& .main": { flexWrap: "wrap" },
      "& .text": { flex: "1 1 170px" },
      "& .control": { marginLeft: "auto" },
    },
  },
});

/**
 * Pill switch
 */
export function Toggle(props: { checked: boolean; disabled?: boolean; onChange: (next: boolean) => void; label?: string }) {
  return (
    <ToggleBase
      type="button"
      role="switch"
      aria-checked={props.checked}
      aria-label={props.label}
      disabled={props.disabled}
      data-on={props.checked ? "" : undefined}
      onClick={() => props.onChange(!props.checked)}
    >
      <i />
    </ToggleBase>
  );
}

const ToggleBase = styled("button", {
  base: {
    position: "relative",
    width: "44px",
    height: "26px",
    padding: 0,
    border: "none",
    borderRadius: "999px",
    cursor: "pointer",
    background: "color-mix(in srgb, var(--md-sys-color-on-surface) 22%, transparent)",
    transition: "background 0.2s",
    "& i": {
      position: "absolute",
      top: "3px",
      left: "3px",
      width: "20px",
      height: "20px",
      borderRadius: "50%",
      background: "#fff",
      boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
      transition: "transform 0.2s cubic-bezier(.22,1,.36,1)",
    },
    "&[data-on]": { background: "var(--md-sys-color-primary)" },
    "&[data-on] i": { background: "var(--md-sys-color-on-primary)", transform: "translateX(18px)" },
    _disabled: { opacity: 0.5, cursor: "default" },
  },
});

/**
 * Pick one of a few options
 */
export function Choice<T extends string>(props: {
  value: T;
  options: { value: T; label: JSX.Element; icon?: string; hint?: JSX.Element }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <ChoiceBase>
      <For each={props.options}>
        {(o) => (
          <button
            type="button"
            disabled={props.disabled}
            data-on={props.value === o.value ? "" : undefined}
            onClick={() => props.onChange(o.value)}
          >
            <Show when={o.icon}>
              <Symbol size={18}>{o.icon!}</Symbol>
            </Show>
            <span class="label">
              {o.label}
              <Show when={o.hint}>
                <small>{o.hint}</small>
              </Show>
            </span>
            <Show when={props.value === o.value}>
              <Symbol size={18} fill>
                check_circle
              </Symbol>
            </Show>
          </button>
        )}
      </For>
    </ChoiceBase>
  );
}

const ChoiceBase = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
    gap: "8px",
    "& button": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "10px 12px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 700,
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
      transition: "box-shadow 0.15s, background 0.15s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
      _disabled: { opacity: 0.6, cursor: "default" },
    },
    "& button > .label": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
    "& button > :not(.label)": { flexShrink: 0 },
    "& button small": { fontSize: "11.5px", fontWeight: 500, color: "var(--md-sys-color-on-surface-variant)" },
    "& button[data-on]": {
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 8%, transparent)",
      color: "var(--md-sys-color-on-surface)",
    },
    "& button[data-on] > :last-child:not(.label)": { color: "var(--md-sys-color-primary)" },
  },
});

/**
 * Highlighted explainer at the top of a page
 */
export const Callout = styled("div", {
  base: {
    display: "flex",
    gap: "14px",
    padding: "16px 18px",
    borderRadius: "18px",
    fontSize: "13px",
    lineHeight: 1.55,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    "& > span:first-child": { flexShrink: 0, color: "var(--md-sys-color-primary)" },
    "& strong": { display: "block", marginBottom: "2px", fontSize: "14px" },
    "& a": { color: "var(--md-sys-color-primary)", fontWeight: 700, textDecoration: "none", cursor: "pointer" },
  },
});

/**
 * Small button for rows
 */
export const RowButton = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "34px",
    padding: "0 14px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "13px",
    fontWeight: 800,
    whiteSpace: "nowrap",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-highest)",
    _hover: { filter: "brightness(1.05)" },
    _disabled: { opacity: 0.55, cursor: "default" },
    "&[data-kind=primary]": { color: "var(--md-sys-color-on-primary)", background: "var(--md-sys-color-primary)" },
    "&[data-kind=danger]": { color: "var(--md-sys-color-on-error)", background: "var(--md-sys-color-error)" },
  },
});
