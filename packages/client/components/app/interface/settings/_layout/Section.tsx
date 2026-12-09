import { JSX, Show } from "solid-js";

import { styled } from "styled-system/jsx";

/**
 * A titled part of a settings page; the sidebar lists these and scrolls to them
 */
export function SettingsSection(props: {
  id: string;
  title: JSX.Element;
  description?: JSX.Element;
  children: JSX.Element;
}) {
  return (
    <Base data-section={props.id}>
      <header>
        <h2>{props.title}</h2>
        <Show when={props.description}>
          <p>{props.description}</p>
        </Show>
      </header>
      {props.children}
    </Base>
  );
}

const Base = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    scrollMarginTop: "24px",
    "& + &": {
      marginTop: "20px",
      paddingTop: "28px",
      borderTop: "1px solid var(--md-sys-color-outline-variant)",
    },
    "& header h2": {
      margin: 0,
      fontSize: "20px",
      fontWeight: 900,
      letterSpacing: "-0.01em",
      color: "var(--md-sys-color-on-surface)",
    },
    "& header p": {
      margin: "4px 0 0",
      fontSize: "13px",
      lineHeight: 1.5,
      color: "var(--md-sys-color-on-surface-variant)",
    },
  },
});

/** Scroll the open settings page to one of its sections */
export function scrollToSection(id: string, attempts = 8) {
  const el = document.querySelector(`[data-section="${id}"]`);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  else if (attempts > 0) setTimeout(() => scrollToSection(id, attempts - 1), 80);
}
