import { BiLogosGithub } from "solid-icons/bi";
import { JSX } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Titlebar } from "@revolt/app/interface/desktop/Titlebar";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import MdDarkMode from "@material-design-icons/svg/filled/dark_mode.svg?component-solid";

import streamVideo from "../../../assets/web/landing/video-stream_gangioHD_Homepage.mp4?url";
import Wordmark from "../../../public/assets/web/wordmark.svg?component-solid";

import { FlowBase } from "./flows/Flow";

/**
 * Authentication page: a showcase on the left, the form on the right
 */
export function AuthPage(props: { children: JSX.Element }) {
  const state = useState();

  return (
    <div style={{ display: "flex", "flex-direction": "column", height: "100%" }}>
      <Titlebar />
      <Base>
        <Glow />
        <Top>
          <a href="/" class="brand" aria-label="Gangio">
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

        <Shell>
          <Showcase>
            <video src={streamVideo} autoplay muted loop playsinline />
            <div class="shade" />
            <div class="copy">
              <span class="kicker">
                <Trans>Free for everyone</Trans>
              </span>
              <h1>
                <Trans>Hang out with your gang.</Trans>
              </h1>
              <p>
                <Trans>Voice, video and chat for your friends and communities, all in one place.</Trans>
              </p>
              <ul>
                <li>
                  <i class="ic"><Symbol size={18} fill>headset_mic</Symbol></i>
                  <Trans>Crystal clear voice and screen sharing</Trans>
                </li>
                <li>
                  <i class="ic"><Symbol size={18} fill>groups</Symbol></i>
                  <Trans>Servers, boosts and Server Tags</Trans>
                </li>
                <li>
                  <i class="ic"><Symbol size={18} fill>storefront</Symbol></i>
                  <Trans>Earn Gang Coins and style your profile</Trans>
                </li>
              </ul>
            </div>
          </Showcase>
          <FlowBase>{props.children}</FlowBase>
        </Shell>

        <Foot>
          <a href="https://github.com/Gangio-App" target="_blank" aria-label="GitHub">
            <BiLogosGithub size={18} />
          </a>
          <a href="/">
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

const Base = styled("div", {
  base: {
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
    maxWidth: "980px",
    margin: "auto",
    borderRadius: "28px",
    overflow: "hidden",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 30px 80px -30px rgba(0, 0, 0, 0.6), inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
    animation: "gangioFadeUp 0.45s cubic-bezier(.22,1,.36,1) both",
    mdDown: { maxWidth: "440px" },
  },
});

const Showcase = styled("div", {
  base: {
    position: "relative",
    flex: "1 1 52%",
    minHeight: "560px",
    overflow: "hidden",
    color: "#fff",
    background: "#0b0b10",
    "& video": {
      position: "absolute",
      inset: 0,
      width: "100%",
      height: "100%",
      objectFit: "cover",
      opacity: 0.55,
      filter: "saturate(1.1)",
    },
    "& .shade": {
      position: "absolute",
      inset: 0,
      background:
        "linear-gradient(180deg, rgba(8, 8, 12, 0.15) 0%, rgba(8, 8, 12, 0.55) 45%, rgba(8, 8, 12, 0.92) 100%), radial-gradient(60% 50% at 20% 100%, rgba(16, 185, 129, 0.35), transparent 70%)",
    },
    "& .copy": {
      position: "absolute",
      left: "36px",
      right: "36px",
      bottom: "36px",
      display: "flex",
      flexDirection: "column",
      gap: "10px",
    },
    "& .kicker": {
      alignSelf: "flex-start",
      padding: "4px 10px",
      borderRadius: "999px",
      fontSize: "11px",
      fontWeight: 800,
      letterSpacing: "0.1em",
      textTransform: "uppercase",
      color: "#6ee7b7",
      background: "rgba(16, 185, 129, 0.16)",
      boxShadow: "inset 0 0 0 1px rgba(110, 231, 183, 0.3)",
    },
    "& h1": { margin: 0, fontSize: "34px", lineHeight: 1.1, fontWeight: 900, letterSpacing: "-0.02em" },
    "& p": { margin: 0, fontSize: "15px", lineHeight: 1.5, opacity: 0.8 },
    "& ul": { listStyle: "none", margin: "8px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: "8px" },
    "& li": { display: "flex", alignItems: "center", gap: "10px", fontSize: "14px", fontWeight: 600 },
    "& li .ic": {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
      width: "32px",
      height: "32px",
      borderRadius: "10px",
      fontStyle: "normal",
      color: "#fff",
      background: "rgba(255, 255, 255, 0.1)",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.12)",
      backdropFilter: "blur(6px)",
    },
    "& li .ic span": { display: "block", lineHeight: 1, color: "#fff" },
    mdDown: { display: "none" },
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
