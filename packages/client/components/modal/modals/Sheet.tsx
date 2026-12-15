import { JSX, Show } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * Header for Gangio's own dialogs: a tinted icon chip, title, optional
 * subtitle and a close button that spins on hover
 */
export function SheetHead(props: {
  icon?: string;
  /** Custom art instead of the icon (a server icon, an avatar) */
  art?: JSX.Element;
  /** Chip colour, defaults to the accent */
  tone?: string;
  title: JSX.Element;
  sub?: JSX.Element;
  onClose: () => void;
}) {
  const { t } = useLingui();
  return (
    <Head style={props.tone ? { "--tone": props.tone } : undefined}>
      <span class="chip">
        <Show when={props.art} fallback={<Symbol size={24}>{props.icon}</Symbol>}>
          {props.art}
        </Show>
      </span>
      <div class="txt">
        <h2>{props.title}</h2>
        <Show when={props.sub}>
          <span>{props.sub}</span>
        </Show>
      </div>
      <button type="button" class="x" aria-label={t`Close`} onClick={props.onClose}>
        <Symbol size={20}>close</Symbol>
      </button>
    </Head>
  );
}

const Head = styled("header", {
  base: {
    "--tone": "var(--md-sys-color-primary)",
    display: "flex",
    alignItems: "center",
    gap: "14px",
    "& .chip": {
      display: "grid",
      placeItems: "center",
      width: "48px",
      height: "48px",
      flexShrink: 0,
      overflow: "hidden",
      borderRadius: "15px",
      color: "var(--tone)",
      background: "color-mix(in srgb, var(--tone) 16%, transparent)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--tone) 30%, transparent)",
      animation: "gangioBadgePop 0.55s cubic-bezier(.2,.9,.3,1.3) both",
    },
    "& .txt": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
    "& h2": { margin: 0, fontSize: "19px", fontWeight: 900, lineHeight: 1.25, overflowWrap: "anywhere" },
    "& .where": { display: "inline-flex", alignItems: "center", gap: "4px" },
    "& .txt > span": { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
    "& .x": {
      alignSelf: "flex-start",
      display: "grid",
      placeItems: "center",
      width: "34px",
      height: "34px",
      flexShrink: 0,
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "background 0.15s, transform 0.25s cubic-bezier(.34,1.56,.64,1)",
      _hover: { background: "var(--md-sys-color-surface-container-high)", transform: "rotate(90deg)" },
    },
  },
});

/**
 * The dialog body: blocks rise in one after another. Buttons inside take
 * `.ghost`, `.primary` and `.danger`; put them in a `.foot`.
 */
export const Sheet = styled("div", {
  base: {
    position: "relative",
    width: "min(480px, 92vw)",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    padding: "22px 24px 20px",
    borderRadius: "28px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.06)",
    "& > *": { animation: "gangioRise 0.4s cubic-bezier(.2,.8,.2,1) backwards" },
    "& > :nth-child(2)": { animationDelay: "40ms" },
    "& > :nth-child(3)": { animationDelay: "80ms" },
    "& > :nth-child(4)": { animationDelay: "120ms" },
    "& > :nth-child(5)": { animationDelay: "160ms" },
    "& > :nth-child(n+6)": { animationDelay: "200ms" },

    "& .label": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "8px",
      margin: "0 0 -8px",
      fontSize: "12px",
      fontWeight: 800,
      letterSpacing: "0.05em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .label small": { fontSize: "11.5px", fontWeight: 700, letterSpacing: 0, textTransform: "none", fontVariantNumeric: "tabular-nums" },

    // text inputs
    "& .field": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      minHeight: "46px",
      padding: "0 8px 0 14px",
      borderRadius: "13px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
      transition: "box-shadow 0.15s, background 0.15s",
      _hover: { boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 16%, transparent)" },
      "&:focus-within": {
        background: "var(--md-sys-color-surface-container-highest)",
        boxShadow:
          "inset 0 0 0 1.5px var(--md-sys-color-primary), 0 0 0 3px color-mix(in srgb, var(--md-sys-color-primary) 18%, transparent)",
      },
    },
    "& .field input, & .field textarea": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      font: "inherit",
      fontSize: "14.5px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      "&::placeholder": { color: "var(--md-sys-color-outline)", fontWeight: 500 },
    },
    "& .field textarea": { resize: "none", padding: "12px 0", lineHeight: 1.45 },

    "& .foot": { display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "8px", marginTop: "4px" },
    "& .foot .grow": { flex: 1 },
    "& .ghost, & .primary, & .danger": {
      position: "relative",
      overflow: "hidden",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "8px",
      height: "42px",
      padding: "0 18px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 800,
      transition: "transform 0.15s cubic-bezier(.34,1.56,.64,1), filter 0.15s, background 0.15s, opacity 0.2s",
      "&:active:not(:disabled)": { transform: "scale(0.96)" },
      _disabled: { cursor: "not-allowed", opacity: 0.45 },
    },
    "& .ghost": {
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .primary, & .danger": {
      minWidth: "112px",
      color: "#fff",
      "&::after": {
        content: '""',
        position: "absolute",
        top: 0,
        bottom: 0,
        left: "-60%",
        width: "45%",
        background: "linear-gradient(100deg, transparent, rgba(255,255,255,0.32), transparent)",
        transform: "skewX(-20deg)",
        opacity: 0,
      },
      "&:hover:not(:disabled)": { filter: "brightness(1.07)", transform: "translateY(-1px)" },
      "&:hover:not(:disabled)::after": { animation: "gangioSweep 0.9s cubic-bezier(.4,0,.2,1)" },
    },
    "& .primary": {
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      boxShadow: "0 10px 22px -12px var(--md-sys-color-primary)",
    },
    "& .danger": { background: "#e5484d", boxShadow: "0 10px 22px -12px #e5484d" },
    "& .spin": {
      width: "16px",
      height: "16px",
      borderRadius: "50%",
      border: "2.5px solid currentColor",
      borderTopColor: "transparent",
      animation: "spin 0.7s linear infinite",
    },
    "@media (prefers-reduced-motion: reduce)": { "& *, & > *": { animation: "none !important" } },
  },
});
