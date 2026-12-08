import { JSX, Show, splitProps } from "solid-js";

import { css } from "styled-system/css";

import { nameEffectFor } from "@revolt/common/lib/gangio";

import { typography } from "../../design/Text";
import { ColouredText } from "../../utils/ColouredText";

type Props = {
  /**
   * Username
   */
  username?: string;

  /**
   * Text colour
   */
  colour?: string;

  /**
   * User ID, used for special name effects
   */
  userId?: string;
};

/**
 * Username
 *
 * @deprecated this seems unideal
 */
export function Username(props: Props) {
  const [local, remote] = splitProps(props, ["username", "colour", "userId"]);

  return (
    <span {...remote} class={typography({ class: "label", size: "large" })}>
      <Show
        when={nameEffectFor(local.userId)}
        fallback={
          <ColouredText colour={local.colour!}>{local.username}</ColouredText>
        }
      >
        <span class={redGlow}>{local.username}</span>
      </Show>
    </span>
  );
}

/**
 * Wrap any name text with the user's name effect (if they have one)
 */
export function NameGlow(props: { userId?: string; children: JSX.Element }) {
  return (
    <Show when={nameEffectFor(props.userId)} fallback={props.children}>
      <span class={redGlow}>{props.children}</span>
    </Show>
  );
}

const redGlow = css({
  display: "inline-block",
  padding: "0 7px",
  borderRadius: "6px",
  color: "#fff",
  fontWeight: 700,
  background: "#e11d48",
  boxShadow: "0 0 10px 1px rgba(225, 29, 72, 0.65)",
  textShadow: "0 0 6px rgba(255, 255, 255, 0.5)",
  animation: "gangioNameGlow 2.4s ease-in-out infinite",
  "@media (prefers-reduced-motion: reduce)": { animation: "none" },
});
