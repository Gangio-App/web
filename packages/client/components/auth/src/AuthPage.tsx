import { BiLogosGithub } from "solid-icons/bi";
import { JSX, createSignal, on, createEffect, onCleanup, onMount } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Titlebar } from "@revolt/app/interface/desktop/Titlebar";
import { useLocation } from "@revolt/routing";
import { useState } from "@revolt/state";

import MdDarkMode from "@material-design-icons/svg/filled/dark_mode.svg?component-solid";

import Wordmark from "../../../public/assets/web/wordmark.svg?component-solid";

import { FlowBase } from "./flows/Flow";

/**
 * Authentication page: single-column sign-in and registration
 */
export function AuthPage(props: { children: JSX.Element }) {
  const state = useState();

  return (
    <div style={{ display: "flex", "flex-direction": "column", height: "100%" }}>
      <Titlebar />
      <Base data-auth-space="">
        <Glow class="sky" />
        <Top>
          <a href="/" rel="external" class="brand" aria-label="Gangio">
            <Wordmark />
          </a>
          <button
            class="theme"
            aria-label="Theme"
            onClick={() =>
              state.theme.setMode(state.theme.activeTheme.darkMode ? "light" : "dark")
            }
          >
            <MdDarkMode width={20} height={20} />
          </button>
        </Top>

        <Shell class="auth-shell">
          <FlowBase>
            <FlowStage>{props.children}</FlowStage>
          </FlowBase>
        </Shell>

        <Foot class="auth-footer">
          <a href="https://github.com/Gangio-App" target="_blank" aria-label="GitHub">
            <BiLogosGithub size={18} />
          </a>
          <a href="/" rel="external">
            <Trans>About</Trans>
          </a>
          <a href="/terms">
            <Trans>Terms of Service</Trans>
          </a>
          <a href="/privacy">
            <Trans>Privacy Policy</Trans>
          </a>
          <a href="/safety">
            <Trans>Safety</Trans>
          </a>
        </Foot>
      </Base>
    </div>
  );
}

/** Rough order of the auth screens, so moving "forward" slides one way and back the other */
const ORDER = ["/login", "/login/auth", "/login/create", "/login/check", "/login/resend", "/login/reset", "/login/verify"];
const rank = (path: string) => {
  let found = 0;
  ORDER.forEach((p, i) => {
    if (path === p || path.startsWith(p + "/")) found = i;
  });
  return found;
};

/**
 * Holds the current form. Its height springs to the new form's height, and a
 * new form swings in from the side in 3D, out of a blur
 */
function FlowStage(props: { children: JSX.Element }) {
  const location = useLocation();
  const [height, setHeight] = createSignal<number>();
  let inner!: HTMLDivElement;
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  onMount(() => {
    const ro = new ResizeObserver(() => setHeight(inner.offsetHeight));
    ro.observe(inner);
    onCleanup(() => ro.disconnect());
  });

  createEffect(
    on(
      () => location.pathname,
      (path, before) => {
        if (before === undefined || path === before || still()) return;
        const dir = rank(path) >= rank(before) ? 1 : -1;
        inner.animate(
          [
            {
              opacity: 0,
              filter: "blur(8px)",
              transform: `perspective(900px) translateX(${dir * 14}px) rotateY(${dir * -3}deg) scale(0.97)`,
            },
            { opacity: 1, filter: "blur(0)", transform: "perspective(900px) translateX(0) rotateY(0) scale(1)" },
          ],
          { duration: 280, easing: "cubic-bezier(.22, 1, .36, 1)" },
        );
      },
      { defer: false },
    ),
  );

  return (
    <Stage style={{ height: height() ? `${height()}px` : undefined }}>
      <div ref={inner} class="inner">
        {props.children}
      </div>
    </Stage>
  );
}

const Stage = styled("div", {
  base: {
    // room for focus rings, which would be clipped at the edge
    margin: "-6px",
    overflow: "hidden",
    transition: "height .28s cubic-bezier(.22,1,.36,1)",
    "& .inner": { padding: "6px", transformOrigin: "50% 50%" },
    "@media (prefers-reduced-motion: reduce)": { transition: "none" },
  },
});

const Base = styled("div", {
  base: {
    // the sign-in screens always wear the Gangio purple, whatever the theme
    "--md-sys-color-primary": "#7C5CFF",
    "--md-sys-color-on-primary": "#ffffff",
    position: "relative",
    flex: 1,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    gap: "20px",
    padding: "24px 32px",
    overflowY: "auto",
    overflowX: "hidden",
    userSelect: "none",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface)",
    scrollbarWidth: "none",
    mdDown: { padding: "18px 16px" },
  },
});

/** Soft brand colour behind everything */
const Glow = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    pointerEvents: "none",
    background:
      "radial-gradient(40% 50% at 15% 20%, rgba(16, 185, 129, 0.16), transparent 70%), radial-gradient(45% 55% at 85% 80%, rgba(124, 92, 255, 0.18), transparent 70%)",
    animation: "gangioHeroDrift 18s ease-in-out infinite alternate",
  },
});

const Top = styled("div", {
  base: {
    position: "relative",
    zIndex: 1,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    "& .brand svg": { height: "26px", width: "auto", fill: "var(--md-sys-color-on-surface)" },
    "& .theme": {
      display: "grid",
      placeItems: "center",
      width: "38px",
      height: "38px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      fill: "currentColor",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "transform 0.2s",
      _hover: { transform: "rotate(-20deg)" },
    },
  },
});

const Shell = styled("div", {
  base: {
    position: "relative",
    zIndex: 1,
    flexShrink: 0,
    display: "flex",
    alignItems: "stretch",
    width: "100%",
    maxWidth: "470px",
    margin: "auto",
    borderRadius: "28px",
    overflow: "hidden",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 30px 80px -30px rgba(0, 0, 0, 0.6), inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
    animation: "gangioFadeUp 0.45s cubic-bezier(.22,1,.36,1) both",
    mdDown: { maxWidth: "440px" },
  },
});

const Foot = styled("div", {
  base: {
    position: "relative",
    zIndex: 1,
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px 18px",
    fontSize: "13px",
    color: "var(--md-sys-color-outline)",
    "& a": { color: "inherit", textDecoration: "none", display: "inline-flex", _hover: { color: "var(--md-sys-color-on-surface)" } },
  },
});
