import { createSignal, onCleanup } from "solid-js";

import { styled } from "styled-system/jsx";

const KEY = "gangio:nav-width";
const MIN = 220;
const MAX = 420;
const DEFAULT = 264;

/** Put the saved sidebar width in place before anything draws */
function applyWidth(w: number) {
  document.documentElement.style.setProperty("--gangio-nav-width", `${w}px`);
}
const saved = Number(localStorage.getItem(KEY));
if (saved >= MIN && saved <= MAX) applyWidth(saved);

/**
 * Common styles for sidebar
 */
export const SidebarBase = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexShrink: 0,
    flexDirection: "column",
    overflow: "hidden",
    width: "var(--gangio-nav-width, var(--layout-width-channel-sidebar))",

    fill: "var(--md-sys-color-on-surface)",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-low)",

    "& a": {
      textDecoration: "none",
    },
  },
});

/**
 * Drag the sidebar's right edge to make it wider or narrower; double-click resets it
 */
export function SidebarResize() {
  const [dragging, setDragging] = createSignal(false);
  let startX = 0;
  let startW = DEFAULT;

  const current = () =>
    parseInt(getComputedStyle(document.documentElement).getPropertyValue("--gangio-nav-width")) || DEFAULT;

  function move(e: PointerEvent) {
    const w = Math.round(Math.min(MAX, Math.max(MIN, startW + e.clientX - startX)));
    applyWidth(w);
  }
  function up() {
    setDragging(false);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    localStorage.setItem(KEY, String(current()));
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
  }
  onCleanup(up);

  return (
    <Handle
      role="separator"
      aria-orientation="vertical"
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      data-dragging={dragging() ? "" : undefined}
      onPointerDown={(e) => {
        e.preventDefault();
        startX = e.clientX;
        startW = current();
        setDragging(true);
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
      }}
      onDblClick={() => {
        applyWidth(DEFAULT);
        localStorage.removeItem(KEY);
      }}
    />
  );
}

const Handle = styled("div", {
  base: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    zIndex: 5,
    width: "6px",
    cursor: "col-resize",
    "&::after": {
      content: '""',
      position: "absolute",
      top: 0,
      bottom: 0,
      right: 0,
      width: "2px",
      background: "transparent",
      transition: "background 0.15s",
    },
    "&:hover::after, &[data-dragging]::after": {
      background: "var(--md-sys-color-primary)",
    },
    "@media (max-width: 768px)": { display: "none" },
  },
});
