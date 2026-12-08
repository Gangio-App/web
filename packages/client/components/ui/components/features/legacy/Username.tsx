import { JSX, Show, splitProps } from "solid-js";

import { css, cx } from "styled-system/css";

import {
  NAME_FONTS,
  NameStyle,
  ensureNameFonts,
  nameStyleFor,
} from "@revolt/common/lib/gangio";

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
   * User ID, used for Gang Shop name styles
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
  const style = () => nameStyleFor(local.userId);

  return (
    <span {...remote} class={typography({ class: "label", size: "large" })}>
      <Show
        when={style()}
        fallback={
          <ColouredText colour={local.colour!}>{local.username}</ColouredText>
        }
      >
        {(s) => (
          <StyledName style={s()}>
            {/* a font on its own keeps the role colour */}
            <Show
              when={s().effect || s().color}
              fallback={
                <ColouredText colour={local.colour!}>
                  {local.username}
                </ColouredText>
              }
            >
              {local.username}
            </Show>
          </StyledName>
        )}
      </Show>
    </span>
  );
}

/**
 * Wrap any name text with the user's name style (if they have one)
 */
export function NameGlow(props: { userId?: string; children: JSX.Element }) {
  return (
    <Show when={nameStyleFor(props.userId)} fallback={props.children}>
      {(s) => <StyledName style={s()}>{props.children}</StyledName>}
    </Show>
  );
}

/**
 * Render text with an explicit name style (shop previews)
 */
export function StyledName(props: { style: NameStyle; children: JSX.Element }) {
  const font = () => (props.style.font ? NAME_FONTS[props.style.font] : undefined);
  const vars = () => {
    if (font()) ensureNameFonts();
    const out: JSX.CSSProperties = {};
    if (props.style.color) out["--nc"] = props.style.color;
    if (font()) out["font-family"] = font()!.css;
    if (props.style.color && !props.style.effect) out.color = props.style.color;
    return out;
  };

  return (
    <span
      class={cx(base, props.style.effect && EFFECTS[props.style.effect])}
      style={vars()}
    >
      {props.children}
    </span>
  );
}

const base = css({
  display: "inline-block",
  maxWidth: "100%",
  overflow: "hidden",
  textOverflow: "ellipsis",
  verticalAlign: "bottom",
  "@media (prefers-reduced-motion: reduce)": { animation: "none !important" },
});

const gradientText = {
  color: "transparent",
  backgroundClip: "text",
  WebkitBackgroundClip: "text",
  WebkitTextFillColor: "transparent",
} as const;

const EFFECTS: Record<string, string> = {
  "red-glow": css({
    padding: "0 7px",
    borderRadius: "6px",
    color: "#fff",
    fontWeight: 700,
    background: "var(--nc, #e11d48)",
    textShadow: "0 0 6px rgba(255, 255, 255, 0.5)",
    animation: "gangioNameGlow 2.4s ease-in-out infinite",
  }),
  "gold-shimmer": css({
    ...gradientText,
    fontWeight: 800,
    backgroundImage:
      "linear-gradient(100deg, #a16207 0%, #facc15 30%, #fff7cc 50%, #facc15 70%, #a16207 100%)",
    backgroundSize: "200% 100%",
    animation: "gangioShimmer 2.8s linear infinite",
  }),
  "neon-pulse": css({
    color: "var(--nc, #22d3ee)",
    fontWeight: 700,
    animation: "gangioNeon 1.8s ease-in-out infinite",
  }),
  rainbow: css({
    ...gradientText,
    fontWeight: 800,
    backgroundImage:
      "linear-gradient(90deg, #ef4444, #f59e0b, #eab308, #22c55e, #06b6d4, #6366f1, #d946ef, #ef4444)",
    backgroundSize: "200% 100%",
    animation: "gangioShimmer 4s linear infinite",
  }),
  fire: css({
    ...gradientText,
    fontWeight: 800,
    backgroundImage:
      "linear-gradient(0deg, #dc2626 0%, #f97316 35%, #facc15 60%, #f97316 80%, #dc2626 100%)",
    backgroundSize: "100% 200%",
    filter: "drop-shadow(0 0 3px rgba(249, 115, 22, 0.65))",
    animation: "gangioFire 1.6s linear infinite",
  }),
};
