import { JSX } from "solid-js";

import { cva } from "styled-system/css";

const shopButton = cva({
  base: {
    all: "unset",
    boxSizing: "border-box",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    minWidth: "96px",
    height: "34px",
    padding: "0 16px",
    borderRadius: "999px",
    fontSize: "13px",
    fontWeight: 700,
    letterSpacing: "0.01em",
    cursor: "pointer",
    whiteSpace: "nowrap",
    transition: "transform .12s ease, box-shadow .15s ease, background .15s ease, opacity .15s ease",
    _active: { transform: "scale(0.96)" },
    _disabled: { cursor: "not-allowed", opacity: 0.45, transform: "none" },
  },
  variants: {
    kind: {
      // Buy: Gangio gradient
      buy: {
        color: "#fff",
        background: "linear-gradient(135deg, #7c5cff 0%, #a855f7 55%, #f472b6 100%)",
        boxShadow: "0 6px 18px rgba(124, 92, 255, 0.35)",
        _hover: { boxShadow: "0 8px 24px rgba(124, 92, 255, 0.5)" },
      },
      // Equip: clean white pill
      equip: {
        color: "#0a0a0a",
        background: "#fff",
        boxShadow: "0 2px 8px rgba(0,0,0,0.18)",
        _hover: { background: "#f1effe" },
      },
      // Equipped: purple outline, shows "Remove" on hover
      equipped: {
        color: "#c4b5fd",
        background: "rgba(124, 92, 255, 0.14)",
        boxShadow: "inset 0 0 0 1.5px rgba(167, 139, 250, 0.7)",
        "& .hover": { display: "none" },
        _hover: {
          color: "#fca5a5",
          background: "rgba(239, 68, 68, 0.12)",
          boxShadow: "inset 0 0 0 1.5px rgba(248, 113, 113, 0.6)",
          "& .idle": { display: "none" },
          "& .hover": { display: "inline" },
        },
      },
      // Locked (not enough coins)
      locked: {
        color: "var(--md-sys-color-on-surface-variant)",
        background: "rgba(255,255,255,0.06)",
        boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.1)",
        cursor: "not-allowed",
      },
      // Secondary link-ish action
      ghost: {
        color: "#fff",
        background: "#0a0a0a",
        _hover: { background: "#26262b" },
      },
    },
  },
  defaultVariants: { kind: "buy" },
});

/**
 * Gangio-branded pill button used in the Gang Shop
 */
export function ShopButton(props: {
  kind?: "buy" | "equip" | "equipped" | "locked" | "ghost";
  disabled?: boolean;
  onClick?: () => void;
  title?: string;
  children: JSX.Element;
}) {
  return (
    <button
      type="button"
      class={shopButton({ kind: props.kind })}
      disabled={props.disabled}
      title={props.title}
      onClick={() => !props.disabled && props.onClick?.()}
    >
      {props.children}
    </button>
  );
}
