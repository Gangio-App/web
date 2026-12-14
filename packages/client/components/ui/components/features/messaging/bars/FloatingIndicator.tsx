import { styled } from "styled-system/jsx";

import { typography } from "@revolt/ui/components/design";

/**
 * Common styles for the floating indicators
 */
export const FloatingIndicator = styled("div", {
  base: {
    // for <Ripple />:
    position: "relative",

    display: "flex",
    userSelect: "none",
    alignItems: "center",

    width: "100%",
    gap: "10px",
    padding: "9px 10px 9px 14px",
    borderRadius: "12px",

    cursor: "pointer",

    ...typography.raw({ size: "small" }),
    fontWeight: 600,

    fill: "var(--md-sys-color-on-surface-variant)",
    color: "var(--md-sys-color-on-surface)",
    backgroundColor: "var(--md-sys-color-surface-container-high)",
    boxShadow:
      "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent), 0 6px 18px rgba(0, 0, 0, 0.32)",

    transition: "background-color 120ms",
    "&:hover": {
      backgroundColor: "var(--md-sys-color-surface-container-highest)",
    },

    "& .action": {
      display: "flex",
      alignItems: "center",
      gap: "4px",
      padding: "4px 10px",
      borderRadius: "8px",
      fontWeight: 700,
      color: "var(--md-sys-color-primary)",
      backgroundColor:
        "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
    "& .dot": {
      width: "8px",
      height: "8px",
      borderRadius: "50%",
      flexShrink: 0,
      backgroundColor: "var(--md-sys-color-primary)",
    },
    "& .muted": {
      fontWeight: 500,
      color: "var(--md-sys-color-on-surface-variant)",
    },

    animation: "slideIn 340ms cubic-bezier(0.2, 0.9, 0.5, 1.16) forwards",
  },
  variants: {
    position: {
      top: {
        "--translateY": "-33px",
      },
      bottom: {
        "--translateY": "33px",
      },
    },
  },
});
