import { JSX } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * Slider with its value and a reset button
 */
export function Range(props: {
  min: number;
  max: number;
  step?: number;
  value: number;
  reset: number;
  format?: (v: number) => string;
  onInput: (v: number) => void;
}) {
  const { t } = useLingui();
  const pct = () => ((Number(props.value) - props.min) / (props.max - props.min)) * 100;
  return (
    <RangeBase>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        value={props.value}
        style={{ "--pct": `${pct()}%` } as JSX.CSSProperties}
        onInput={(e) => props.onInput(Number(e.currentTarget.value))}
      />
      <b>{props.format ? props.format(Number(props.value)) : `${Number(props.value)}px`}</b>
      <button
        type="button"
        title={t`Reset`}
        disabled={Number(props.value) === props.reset}
        onClick={() => props.onInput(props.reset)}
      >
        <Symbol size={18}>restart_alt</Symbol>
      </button>
    </RangeBase>
  );
}

const RangeBase = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    "& input": {
      flex: 1,
      height: "6px",
      appearance: "none",
      borderRadius: "999px",
      cursor: "pointer",
      background:
        "linear-gradient(to right, var(--md-sys-color-primary) var(--pct), color-mix(in srgb, var(--md-sys-color-on-surface) 18%, transparent) var(--pct))",
      "&::-webkit-slider-thumb": {
        appearance: "none",
        width: "18px",
        height: "18px",
        borderRadius: "50%",
        background: "var(--md-sys-color-primary)",
        boxShadow: "0 0 0 4px color-mix(in srgb, var(--md-sys-color-primary) 22%, transparent)",
      },
      "&::-moz-range-thumb": {
        width: "18px",
        height: "18px",
        border: "none",
        borderRadius: "50%",
        background: "var(--md-sys-color-primary)",
      },
    },
    "& b": { minWidth: "44px", fontSize: "13px", fontWeight: 800, textAlign: "right" },
    "& button": {
      display: "grid",
      placeItems: "center",
      width: "30px",
      height: "30px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)" },
      _disabled: { opacity: 0.3, cursor: "default" },
    },
  },
});
