import { JSX, createSignal, onCleanup, onMount } from "solid-js";

import { css } from "styled-system/css";

/**
 * Single-line text that shrinks to fit the room left in its row
 * (styled name fonts are wider than the UI font). Below `min` it
 * falls back to an ellipsis.
 */
export function FitText(props: { children: JSX.Element; min?: number; style?: JSX.CSSProperties }) {
  let outer!: HTMLDivElement;
  let inner!: HTMLSpanElement;
  const [scale, setScale] = createSignal(1);

  /** Room in the row: the parent's width minus everything else in it */
  function room() {
    const row = outer.parentElement;
    if (!row) return outer.clientWidth;
    const style = getComputedStyle(row);
    const gap = parseFloat(style.columnGap || style.gap || "0") || 0;
    let used = 0;
    let count = 0;
    for (const child of Array.from(row.children) as HTMLElement[]) {
      count++;
      if (child !== outer) used += child.offsetWidth;
    }
    const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    return row.clientWidth - padding - used - gap * Math.max(0, count - 1);
  }

  function fit() {
    if (!outer || !inner) return;
    const current = scale();
    const natural = inner.offsetWidth / current;
    if (!natural) return;
    const next = Math.max(props.min ?? 0.72, Math.min(1, (room() - 1) / natural));
    if (Math.abs(next - current) > 0.01) setScale(next);
  }

  onMount(() => {
    const observer = new ResizeObserver(() => requestAnimationFrame(fit));
    observer.observe(outer);
    if (outer.parentElement) observer.observe(outer.parentElement);
    // name fonts load late and change the width
    document.fonts?.ready.then(fit);
    fit();
    onCleanup(() => observer.disconnect());
  });

  return (
    <div
      ref={outer}
      style={{
        "min-width": 0,
        flex: "0 1 auto",
        overflow: "hidden",
        "white-space": "nowrap",
        "text-overflow": "ellipsis",
        ...props.style,
      }}
    >
      <span ref={inner} class={inherit} style={{ "font-size": `${scale()}em`, "white-space": "nowrap" }}>
        {props.children}
      </span>
    </div>
  );
}

/** Text inside follows our size, even if it sets its own */
const inherit = css({ "& *": { fontSize: "inherit !important" } });
