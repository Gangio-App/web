import { JSX, Show } from "solid-js";

import { defineKeyframes } from "@pandacss/dev";
import { styled } from "styled-system/jsx";

import { Column, Row } from "@revolt/ui";

import envelope from "./envelope.svg";

/**
 * Container for authentication page flows
 */
export const FlowBase = styled("div", {
  base: {
    flex: "1 1 48%",
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    gap: "18px",
    minWidth: 0,
    padding: "44px 44px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    "& a": { textDecoration: "none" },
    mdDown: { padding: "32px 24px" },
  },
});

/**
 * Envelope animation
 * TODO: I don't think this is how you use it
 */
const EnvelopeAnimation = defineKeyframes({
  fadeIn: {
    "0%": {
      opacity: 0,
      transform: "translateY(-24px)",
    },
    "100%": {
      opacity: 1,
      transform: "translateY(-4px)",
    },
  },
});

/**
 * Mail emoji
 */
const Mail = styled("img", {
  base: {
    height: "1.8em",
    transform: "translateY(-4px)",
    animationDuration: "0.5s",
    animationIterationCount: 1,
    animationTimingFunction: "ease",
    animationName: EnvelopeAnimation,
  },
});

/**
 * Common flow title component
 */
export function FlowTitle(props: {
  children: JSX.Element;
  subtitle?: JSX.Element;
  emoji?: "wave" | "mail";
}) {
  return (
    <Column gap="sm" style={{ "margin-bottom": "14px" }}>
      <Row align gap="sm">
        {/* the wave emoji read as cartoonish: only the mail one stays */}
        <Show when={props.emoji === "mail"}>
          <Mail src={envelope} />
        </Show>
        <span style={{ "font-size": "30px", "font-weight": 800, "letter-spacing": "-0.025em", "line-height": 1.12 }}>
          {props.children}
        </span>
      </Row>
      <Show when={props.subtitle}>
        <span style={{ "font-size": "15px", "line-height": 1.5, color: "var(--md-sys-color-on-surface-variant)" }}>
          {props.subtitle}
        </span>
      </Show>
    </Column>
  );
}
