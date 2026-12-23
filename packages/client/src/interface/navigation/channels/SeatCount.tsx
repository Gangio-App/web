import { css } from "styled-system/css";

/**
 * People in a voice channel and its limit: two halves split by a slanted edge.
 * The first number stays dim until somebody joins.
 */
export function SeatCount(props: { used: number; limit: number }) {
  return (
    <span
      class={seats}
      role="img"
      aria-label={`${props.used} / ${props.limit}`}
      data-used={props.used ? "" : undefined}
    >
      <span>{String(props.used).padStart(2, "0")}</span>
      <span>{String(props.limit).padStart(2, "0")}</span>
    </span>
  );
}

const seats = css({
  display: "inline-flex",
  flexShrink: 0,
  height: "18px",
  overflow: "hidden",
  borderRadius: "5px",
  fontFamily: "var(--fonts-monospace, monospace)",
  fontSize: "11.5px",
  fontWeight: 500,
  lineHeight: "18px",
  background: "color-mix(in srgb, var(--md-sys-color-on-surface) 4%, transparent)",
  "& > :first-child": { padding: "0 3px 0 6px", color: "var(--md-sys-color-outline)" },
  "& > :last-child": {
    padding: "0 6px 0 8px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "color-mix(in srgb, var(--md-sys-color-on-surface) 11%, transparent)",
    clipPath: "polygon(5px 0, 100% 0, 100% 100%, 0 100%)",
  },
  "&[data-used] > :first-child": { color: "var(--md-sys-color-on-surface)" },
});
