import { JSX, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { styled } from "styled-system/jsx";

/**
 * "You have unsaved changes" bar that floats at the bottom of the screen,
 * lined up with the settings page it belongs to, however far you scroll.
 */
export function SaveBar(props: { children: JSX.Element }) {
  let marker!: HTMLSpanElement;
  const [box, setBox] = createSignal<{ left: number; width: number }>();

  onMount(() => {
    const host = marker.parentElement!;
    const measure = () => {
      const r = host.getBoundingClientRect();
      if (r.width) setBox({ left: r.left, width: r.width });
    };
    measure();

    // the settings window animates in, so measure again once it settles
    const timers = [60, 250, 500].map((ms) => setTimeout(measure, ms));
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    window.addEventListener("resize", measure);

    onCleanup(() => {
      timers.forEach(clearTimeout);
      observer.disconnect();
      window.removeEventListener("resize", measure);
    });
  });

  return (
    <>
      <span ref={marker} style={{ display: "none" }} />
      <Portal>
        <Bar
          style={{
            left: `${box()?.left ?? 0}px`,
            width: box() ? `${box()!.width}px` : undefined,
            visibility: box() ? "visible" : "hidden",
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {props.children}
        </Bar>
      </Portal>
    </>
  );
}

const Bar = styled("div", {
  base: {
    position: "fixed",
    bottom: "24px",
    zIndex: 10000,
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "10px 10px 10px 18px",
    borderRadius: "14px",
    fontSize: "14px",
    fontWeight: 600,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-highest)",
    boxShadow: "0 16px 40px -12px rgba(0, 0, 0, 0.55), inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    animation: "gangioFadeUp 0.22s cubic-bezier(.22,1,.36,1) both",
    "& > span": { flex: 1, minWidth: 0 },
    "& .err": { color: "var(--md-sys-color-error)" },
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "36px",
      padding: "0 16px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontWeight: 700,
    },
    "& .reset": { color: "var(--md-sys-color-on-surface)", background: "transparent", _hover: { textDecoration: "underline" } },
    "& .save": {
      color: "#fff",
      background: "#10b981",
      _hover: { filter: "brightness(1.08)" },
      _disabled: { opacity: 0.5, cursor: "default" },
    },
  },
});
