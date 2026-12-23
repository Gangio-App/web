import { JSX } from "solid-js";

import { styled } from "styled-system/jsx";

/**
 * Soft rings spreading out from an avatar while a call rings
 */
export function RingingAvatar(props: { active: boolean; size: number; children: JSX.Element }) {
  return (
    <Holder
      data-active={props.active ? "" : undefined}
      style={{ width: `${props.size}px`, height: `${props.size}px` }}
    >
      <i />
      <i />
      {props.children}
    </Holder>
  );
}

const Holder = styled("div", {
  base: {
    position: "relative",
    flexShrink: 0,
    "& > i": {
      position: "absolute",
      inset: 0,
      borderRadius: "50%",
      background: "var(--md-sys-color-primary)",
      opacity: 0,
      pointerEvents: "none",
    },
    "& > :not(i)": { position: "relative" },
    "&[data-active] > i": { animation: "gangio-ring 2.2s ease-out infinite" },
    "&[data-active] > i + i": { animationDelay: "1.1s" },
    "@media (prefers-reduced-motion: reduce)": {
      "&[data-active] > i": { animation: "none", opacity: 0.18, transform: "scale(1.18)" },
      "&[data-active] > i + i": { opacity: 0 },
    },
  },
});
