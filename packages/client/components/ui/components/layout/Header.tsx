import { styled } from "styled-system/jsx";

export interface Props {
  readonly placement: "primary" | "secondary";

  readonly topBorder?: boolean;
  readonly bottomBorder?: boolean;
}

/**
 * Header component
 */
export const Header = styled("div", {
  base: {
    gap: "10px",
    flex: "0 auto",
    display: "flex",
    flexShrink: 0,
    padding: "0 16px",
    alignItems: "center",
    fontWeight: 600,
    userSelect: "none",
    overflow: "hidden",
    position: "relative",
    height: "var(--gangio-header-height, 54px)",
    borderBottom: "1px solid var(--gangio-divider)",

    color: "var(--md-sys-color-on-surface)",
    fill: "var(--md-sys-color-on-surface)",

    backgroundSize: "cover !important",
    backgroundPosition: "center !important",
    "& svg": {
      flexShrink: 0,
    },

    // phones: room for the title next to all the buttons
    "@media (max-width: 768px)": { gap: "2px", padding: "0 6px 0 10px" },
  },
  variants: {
    placement: {
      primary: {
        borderInlineStart: "1px solid var(--gangio-divider)",
      },
      secondary: {},
    },
    image: {
      true: {
        color: "white",
        fill: "white",

        padding: 0,
        alignItems: "flex-end",
        justifyContent: "stretch",
        textShadow: "0px 1px 2px rgba(0, 0, 0, 0.6)",
        height: "128px",
        borderBottom: "none",

        "& > div": {
          flexGrow: 1,
          padding: "6px 14px",
          background: "linear-gradient(0deg, rgba(0, 0, 0, 0.72), transparent)",
        },
      },
      false: {},
    },
    transparent: {
      true: {
        width: "100%",
        zIndex: "10",
      },
      false: {},
    },
  },
  defaultVariants: {
    placement: "primary",
    image: false,
    transparent: false,
  },
});

/**
 * Position an element below a floating header
 *
 * Ensure you place a div inside to make the positioning work
 */
export const BelowFloatingHeader = styled("div", {
  base: {
    position: "relative",
    zIndex: "10",

    // i guess this works, probably refactor this later
    "& > div > div": {
      width: "100%",
      position: "absolute",
      top: "var(--gap-md)",
    },
  },
});
