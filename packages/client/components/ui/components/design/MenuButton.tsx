import { JSX, Show, splitProps } from "solid-js";

import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { Ripple } from "./Ripple";

export type Props = {
  /**
   * Button size
   * @default thin
   */
  readonly size?: "thin" | "normal";

  /**
   * Button attention
   * @default normal
   */
  readonly attention?: "muted" | "normal" | "active" | "selected";

  /**
   * Button icon
   */
  readonly icon?: JSX.Element;

  /**
   * Button content
   */
  readonly children?: JSX.Element;

  /**
   * Alert indicator: a dot, red when given a number (of mentions)
   */
  readonly alert?: number | boolean;

  /**
   * Hover actions
   */
  readonly actions?: JSX.Element;
};

/**
 * Button intended for sidebar contexts
 */
export function MenuButton(props: Props & JSX.HTMLAttributes<HTMLDivElement>) {
  const [local, other] = splitProps(props, [
    "attention",
    "size",
    "icon",
    "children",
    "alert",
    "actions",
  ]);

  return (
    // TODO: port to panda-css to merge down components
    <div
      {...other}
      classList={{
        [base({
          attention: local.attention,
          size: local.size,
        })]: true,
      }}
      // @codegen directives props=other include=floating
    >
      <Ripple />
      {/* <Base {...other} align> */}
      {local.icon}
      <Content>{local.children}</Content>
      <Show when={local.alert}>
        <span class="hover-hide">
          <Dot data-mention={typeof local.alert === "number" ? "" : undefined} />
        </span>
      </Show>
      {local.actions && (
        <Actions class="hover-show" onClick={(e) => e.stopPropagation()}>
          {local.actions}
        </Actions>
      )}
      {/* </Base> */}
    </div>
  );
}

/**
 * New messages in here
 */
const Dot = styled("span", {
  base: {
    display: "block",
    flexShrink: 0,
    width: "7px",
    height: "7px",
    borderRadius: "50%",
    background: "var(--md-sys-color-on-surface)",

    "&[data-mention]": {
      background: "#e5484d",
    },
  },
});

/**
 * Top-level container
 */
const base = cva({
  base: {
    flexShrink: 0,

    fontWeight: 500,
    fontSize: "15px",
    userSelect: "none",
    cursor: "pointer",

    // for <Ripple />:
    position: "relative",

    display: "flex",
    alignItems: "center",
    margin: "0 var(--gap-md)",
    padding: "0 var(--gap-md)",
    // same corner as the server channel rows
    borderRadius: "10px",

    color: "var(--color)",
    fill: "var(--color)",

    "& > svg": {
      alignSelf: "center",
    },

    // swap `.hover-hide` elements w/  `.hover-show` elements on hover
    "&:hover .hover-hide, &:not(:hover) .hover-show": {
      display: "none",
    },
  },
  variants: {
    size: {
      normal: {
        height: "42px",
        gap: "var(--gap-md)",
      },
      thin: {
        height: "32px",
        gap: "var(--gap-sm)",

        // implicitly align center since we won't stack anything
        alignItems: "center",
      },
    },
    attention: {
      normal: {
        "--color": "var(--md-sys-color-outline)",
        background: "transparent",
      },
      muted: {
        "--color": "var(--md-sys-color-outline-variant)",
        background: "transparent",

        "& img": {
          opacity: "0.3",
        },
      },
      active: {
        "--color": "var(--md-sys-color-on-surface)",
        background: "transparent",
      },
      selected: {
        "--color": "var(--md-sys-color-on-surface)",
        background: "var(--md-sys-color-surface-container-highest)",
        // a short accent bar on the left marks where you are
        "&::before": {
          content: '""',
          position: "absolute",
          left: "-6px",
          top: "50%",
          width: "4px",
          height: "20px",
          marginTop: "-10px",
          borderRadius: "0 4px 4px 0",
          background: "var(--md-sys-color-primary)",
          animation: "gangioBarIn 0.25s cubic-bezier(.34, 1.56, .64, 1)",
        },
      },
    },
  },
  defaultVariants: {
    size: "normal",
    attention: "normal",
  },
});

/**
 * Textual content
 */
const Content = styled("div", {
  base: {
    flexGrow: 1,
    minWidth: 0,
  },
});

/**
 * Right-side actions
 */
const Actions = styled("div", {
  base: {
    alignSelf: "center",

    display: "flex",
    alignItems: "center",
    flexDirection: "row",
    gap: "var(--gap-sm)",
  },
});
