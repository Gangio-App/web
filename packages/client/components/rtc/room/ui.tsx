import { type ComponentProps, type JSX, splitProps } from "solid-js";

import { styled } from "styled-system/jsx";

import { floating as attachFloating } from "@revolt/ui/directives";

/**
 * The look of everything on top of the 3D room: cream, round and a little
 * raised, like the furniture in it.
 */
export const INK = "#3b2a5c";

/** A tray that holds buttons */
export const Tray = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    padding: "5px",
    borderRadius: "20px",
    background: "#fff8f1",
    boxShadow: "0 4px 0 #dccbea, 0 12px 22px -10px rgba(40, 20, 70, 0.45)",
  },
});

const PuffButton = styled("button", {
  base: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "7px",
    minWidth: "42px",
    height: "42px",
    padding: "0 9px",
    border: "none",
    borderRadius: "15px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "14px",
    fontWeight: 800,
    whiteSpace: "nowrap",
    color: "#3b2a5c",
    background: "transparent",
    transition: "background 0.15s, transform 0.18s cubic-bezier(.34,1.56,.64,1), box-shadow 0.15s",
    "& svg": { flexShrink: 0, transition: "transform 0.22s cubic-bezier(.34,1.8,.64,1)" },
    _hover: { background: "#f3e8fb", "& svg": { transform: "translateY(-2px) scale(1.1) rotate(-4deg)" } },
    "&:active": { transform: "translateY(2px)" },
    "&[data-on]": { color: "#fff", background: "#7c5cff", boxShadow: "inset 0 -3px 0 #5f41dd" },
    "&:focus-visible": { outline: "3px solid #7c5cff", outlineOffset: "2px" },
    _disabled: { opacity: 0.5, cursor: "default" },
  },
  variants: {
    kind: {
      plain: {},
      cream: { background: "#fff8f1", boxShadow: "0 4px 0 #dccbea", _hover: { background: "#fff" }, "&:active": { transform: "translateY(4px)", boxShadow: "0 0 0 #dccbea" } },
      main: {
        padding: "0 18px",
        color: "#fff",
        background: "#7c5cff",
        boxShadow: "0 4px 0 #5a3cd6",
        _hover: { background: "#8b6dff" },
        "&:active": { transform: "translateY(4px)", boxShadow: "0 0 0 #5a3cd6" },
      },
      soft: { padding: "0 16px", background: "#efe3f9", boxShadow: "0 4px 0 #dac7ea", _hover: { background: "#f5ecfc" }, "&:active": { transform: "translateY(4px)", boxShadow: "0 0 0 #dac7ea" } },
    },
  },
  defaultVariants: { kind: "plain" },
});

/**
 * Round, puffy button; goes down when pressed. A directive only works on a real
 * element, so the tooltip given with use:floating is attached to the button here.
 */
export function Puff(props: ComponentProps<typeof PuffButton> & { "use:floating"?: JSX.Directives["floating"] }) {
  const [tip, rest] = splitProps(props, ["use:floating", "ref"]);
  return (
    <PuffButton
      {...rest}
      ref={(el: HTMLButtonElement) => {
        if (tip["use:floating"]) attachFloating(el, () => tip["use:floating"] as JSX.Directives["floating"] & object);
        (tip.ref as ((el: HTMLButtonElement) => void) | undefined)?.(el);
      }}
    />
  );
}

/** A floating card: menus, help, the wardrobe */
export const Card = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    borderRadius: "26px",
    color: "#3b2a5c",
    background: "#fff8f1",
    boxShadow: "0 6px 0 #dccbea, 0 24px 44px -18px rgba(40, 20, 70, 0.55)",
    animation: "gangioPopIn 0.28s cubic-bezier(.34,1.56,.64,1)",
    "& h3": { margin: 0, fontSize: "16px", fontWeight: 900 },
    "& kbd": {
      display: "inline-grid",
      placeItems: "center",
      minWidth: "24px",
      height: "24px",
      padding: "0 6px",
      borderRadius: "8px",
      fontFamily: "inherit",
      fontSize: "12px",
      fontWeight: 900,
      color: "#3b2a5c",
      background: "#fff",
      boxShadow: "inset 0 0 0 1.5px #dccbea, inset 0 -3px 0 #e8dcf3",
    },
  },
});

/** On and off, with a knob that squashes */
export const Knob = styled("span", {
  base: {
    position: "relative",
    flexShrink: 0,
    width: "42px",
    height: "25px",
    borderRadius: "13px",
    background: "#d9cbe6",
    transition: "background 0.2s",
    _after: {
      content: '""',
      position: "absolute",
      left: "3px",
      top: "3px",
      width: "19px",
      height: "19px",
      borderRadius: "10px",
      background: "#fff",
      boxShadow: "0 2px 0 rgba(59,42,92,0.18)",
      transition: "transform 0.24s cubic-bezier(.34,1.56,.64,1), width 0.15s",
    },
    "&[data-on]": { background: "#7c5cff", _after: { transform: "translateX(17px)" } },
    "button:active > &": { _after: { width: "23px" } },
  },
});
