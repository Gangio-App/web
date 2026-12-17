import { JSX, onMount, splitProps } from "solid-js";

import { styled } from "styled-system/jsx";

import { typography } from "../design";

/**
 * Base element for the tooltip
 */
export const TooltipBase = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "6px",
    maxWidth: "340px",
    padding: "10px 14px",
    borderRadius: "12px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-highest)",
    border: "1px solid var(--gangio-divider)",
    boxShadow: "0 8px 20px -6px rgba(0, 0, 0, 0.45)",
    textAlign: "center",

    ...typography.raw({
      class: "label",
      size: "medium",
    }),
    fontSize: "14.5px",
    lineHeight: "1.35",
  },
});

/**
 * Keyboard shortcut drawn as small keycaps
 */
export const TooltipKeys = styled("div", {
  base: {
    display: "flex",
    gap: "4px",
    "& kbd": {
      minWidth: "20px",
      padding: "1px 6px",
      borderRadius: "5px",
      fontFamily: "inherit",
      fontSize: "11px",
      fontWeight: 700,
      lineHeight: "18px",
      textAlign: "center",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-low)",
      boxShadow: "inset 0 -1px 0 var(--gangio-divider)",
    },
  },
});

type Props = {
  /**
   * Tooltip trigger area
   */
  children: JSX.Element;
} & (JSX.Directives["floating"] & object)["tooltip"];

/**
 * Tooltip component
 */
export function Tooltip(props: Props) {
  const [local, remote] = splitProps(props, ["children"]);
  let wrapper!: HTMLDivElement;

  // screen readers land on the link or button inside, so name that too
  onMount(() => {
    const target = wrapper.querySelector("a, button");
    const label =
      typeof remote.content === "string" ? remote.content : (remote as { aria?: string }).aria;
    if (target && label && !target.getAttribute("aria-label")) {
      target.setAttribute("aria-label", label);
    }
  });

  return (
    <div
      ref={wrapper}
      use:floating={{
        tooltip: remote as never,
      }}
    >
      {local.children}
    </div>
  );
}
