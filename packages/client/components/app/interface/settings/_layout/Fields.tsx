import { JSX, Show, splitProps } from "solid-js";

import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * Labelled text field in the settings look
 */
export function TextInput(
  props: JSX.InputHTMLAttributes<HTMLInputElement> & { label?: JSX.Element; hint?: JSX.Element; count?: number },
) {
  const [local, rest] = splitProps(props, ["label", "hint", "count"]);
  return (
    <FieldBase>
      <Show when={local.label}>
        <label>{local.label}</label>
      </Show>
      <input {...rest} />
      <Show when={local.hint || local.count !== undefined}>
        <div class="foot">
          <span>{local.hint}</span>
          <Show when={local.count !== undefined && rest.maxLength}>
            <span>
              {local.count}/{rest.maxLength}
            </span>
          </Show>
        </div>
      </Show>
    </FieldBase>
  );
}

/**
 * Labelled multi-line field
 */
export function TextArea(
  props: JSX.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: JSX.Element; count?: number },
) {
  const [local, rest] = splitProps(props, ["label", "count"]);
  return (
    <FieldBase>
      <Show when={local.label}>
        <label>{local.label}</label>
      </Show>
      <textarea {...rest} />
      <Show when={local.count !== undefined && rest.maxLength}>
        <div class="foot">
          <span />
          <span>
            {local.count}/{rest.maxLength}
          </span>
        </div>
      </Show>
    </FieldBase>
  );
}

/**
 * Native select dressed up to match
 */
export function SelectBox(props: JSX.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <SelectBase>
      <select {...props} />
      <Symbol size={20}>expand_more</Symbol>
    </SelectBase>
  );
}

/**
 * Search field with an icon
 */
export function SearchBox(props: JSX.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <SearchBase>
      <Symbol size={18}>search</Symbol>
      <input type="search" {...props} />
    </SearchBase>
  );
}

const field = {
  width: "100%",
  padding: "10px 12px",
  border: "none",
  borderRadius: "10px",
  outline: "none",
  font: "inherit",
  fontSize: "14px",
  color: "var(--md-sys-color-on-surface)",
  background: "var(--md-sys-color-surface-container-high)",
  boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
  transition: "box-shadow 0.12s",
  _focus: { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
  _disabled: { opacity: 0.6 },
} as const;

const FieldBase = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    "& label": { fontSize: "12px", fontWeight: 800, letterSpacing: "0.02em", color: "var(--md-sys-color-on-surface-variant)" },
    "& input, & textarea": field,
    "& textarea": { minHeight: "88px", resize: "vertical", lineHeight: 1.45 },
    "& .foot": { display: "flex", justifyContent: "space-between", fontSize: "11.5px", color: "var(--md-sys-color-outline)" },
  },
});

const SelectBase = styled("div", {
  base: {
    position: "relative",
    minWidth: "200px",
    "& select": { ...field, appearance: "none", paddingRight: "36px", cursor: "pointer" },
    "& > span": {
      position: "absolute",
      right: "10px",
      top: "50%",
      transform: "translateY(-50%)",
      pointerEvents: "none",
      color: "var(--md-sys-color-on-surface-variant)",
    },
  },
});

const SearchBase = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "40px",
    padding: "0 12px",
    borderRadius: "10px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    "&:focus-within": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      font: "inherit",
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
    },
  },
});

/**
 * One entry in a list card: picture, two lines of text, actions on the right
 */
export function ListItem(props: {
  media?: JSX.Element;
  title: JSX.Element;
  subtitle?: JSX.Element;
  actions?: JSX.Element;
  onClick?: () => void;
  lead?: JSX.Element;
}) {
  return (
    <ItemBase data-clickable={props.onClick ? "" : undefined} onClick={props.onClick}>
      {props.lead}
      <Show when={props.media}>
        <span class="media">{props.media}</span>
      </Show>
      <span class="text">
        <strong>{props.title}</strong>
        <Show when={props.subtitle}>
          <small>{props.subtitle}</small>
        </Show>
      </span>
      <Show when={props.actions}>
        <span class="actions" onClick={(e) => e.stopPropagation()}>
          {props.actions}
        </span>
      </Show>
    </ItemBase>
  );
}

const ItemBase = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "60px",
    padding: "10px 14px",
    color: "var(--md-sys-color-on-surface)",
    transition: "background 0.12s",
    "&[data-clickable]": {
      cursor: "pointer",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 4%, transparent)" },
    },
    "& .media": { flexShrink: 0, display: "grid", placeItems: "center" },
    "& .text": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
    "& .text strong": { fontSize: "14px", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .text small": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .actions": { flexShrink: 0, display: "flex", alignItems: "center", gap: "6px" },
  },
});

/**
 * Square icon button for list actions
 */
export const IconAction = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "34px",
    height: "34px",
    border: "none",
    borderRadius: "9px",
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    transition: "background 0.12s, color 0.12s",
    _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
    "&[data-danger]": { _hover: { color: "var(--md-sys-color-error)", background: "color-mix(in srgb, var(--md-sys-color-error) 14%, transparent)" } },
    _disabled: { opacity: 0.5, cursor: "default" },
  },
});

/**
 * Centered note for empty lists and loading
 */
export function EmptyNote(props: { icon: string; title: JSX.Element; text?: JSX.Element }) {
  return (
    <EmptyBase>
      <span class="circle">
        <Symbol size={28}>{props.icon}</Symbol>
      </span>
      <strong>{props.title}</strong>
      <Show when={props.text}>
        <p>{props.text}</p>
      </Show>
    </EmptyBase>
  );
}

const EmptyBase = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "6px",
    padding: "32px 16px",
    textAlign: "center",
    "& .circle": {
      display: "grid",
      placeItems: "center",
      width: "56px",
      height: "56px",
      marginBottom: "4px",
      borderRadius: "50%",
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
    "& strong": { fontSize: "15px", fontWeight: 800 },
    "& p": { margin: 0, maxWidth: "340px", fontSize: "13px", lineHeight: 1.45, color: "var(--md-sys-color-on-surface-variant)" },
  },
});

/**
 * Row of things above a list: search on the left, a button on the right
 */
export const Toolbar = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    "& > :first-child": { flex: 1 },
  },
});

/**
 * Accent button for the main action of a page
 */
export const PrimaryButton = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    height: "40px",
    padding: "0 16px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "14px",
    fontWeight: 800,
    whiteSpace: "nowrap",
    color: "var(--md-sys-color-on-primary)",
    background: "var(--md-sys-color-primary)",
    _hover: { filter: "brightness(1.08)" },
    _disabled: { opacity: 0.5, cursor: "default" },
  },
});
