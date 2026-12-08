import { JSX } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

export const SHOP_HERO = "/assets/web/shop-hero.webp";

/**
 * Full-width artwork header: text on the left, art on the right,
 * and a soft blur that melts into the page at the bottom
 */
export function ShopHero(props: { title: JSX.Element; subtitle: JSX.Element; children?: JSX.Element }) {
  return (
    <Hero>
      <div class="art" />
      <div class="blur" />
      <div class="content">
        <h1>{props.title}</h1>
        <p>{props.subtitle}</p>
        {props.children}
      </div>
    </Hero>
  );
}

/**
 * "What can I get with Gang Coins?" banner
 */
export function CoinsBanner(props: { onLearnMore: () => void }) {
  return (
    <Banner>
      <div class="art" />
      <div class="content">
        <h2><Trans>What can I get with Gang Coins?</Trans></h2>
        <p>
          <Trans>
            Dress up your profile with frames and name styles, send super reactions, gift your friends or boost your favourite servers.
          </Trans>{" "}
          <button class="more" onClick={() => props.onLearnMore()}>
            <Trans>Learn more</Trans>
            <Symbol size={16}>arrow_forward</Symbol>
          </button>
        </p>
      </div>
    </Banner>
  );
}

const PAGE_BG = "var(--md-sys-color-surface-container-lowest)";

const Hero = styled("div", {
  base: {
    position: "relative",
    // bleed to the edges of the scrolling area
    margin: "-20px -24px 0",
    minHeight: "280px",
    display: "flex",
    alignItems: "flex-start",
    overflow: "hidden",
    isolation: "isolate",
    "& .art": {
      position: "absolute",
      inset: 0,
      zIndex: -2,
      background: `url('${SHOP_HERO}') 72% 30% / cover no-repeat, #06291f`,
      animation: "gangioHeroDrift 18s ease-in-out infinite alternate",
      "@media (prefers-reduced-motion: reduce)": { animation: "none" },
    },
    // left side darker so the text reads; bottom melts into the page
    "& .art::after": {
      content: '""',
      position: "absolute",
      inset: 0,
      background: `linear-gradient(90deg, rgba(3, 26, 19, 0.85) 0%, rgba(3, 26, 19, 0.45) 38%, transparent 62%)`,
    },
    "& .blur": {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      height: "48%",
      zIndex: -1,
      background: `linear-gradient(180deg, transparent 0%, ${PAGE_BG} 100%)`,
      backdropFilter: "blur(14px) saturate(1.1)",
      maskImage: "linear-gradient(180deg, transparent 0%, black 75%)",
    },
    "& .content": {
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      maxWidth: "980px",
      width: "100%",
      margin: "0 auto",
      padding: "44px 24px 76px",
      color: "#fff",
    },
    "& h1": {
      margin: 0,
      fontSize: "38px",
      fontWeight: 900,
      lineHeight: 1.05,
      letterSpacing: "-0.02em",
      textShadow: "0 2px 18px rgba(0, 0, 0, 0.45)",
      "@media (max-width: 640px)": { fontSize: "30px" },
    },
    "& p": {
      margin: 0,
      maxWidth: "420px",
      fontSize: "15px",
      lineHeight: 1.5,
      color: "rgba(236, 253, 245, 0.85)",
      textShadow: "0 1px 8px rgba(0, 0, 0, 0.4)",
    },
  },
});

const Banner = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    minHeight: "180px",
    borderRadius: "22px",
    overflow: "hidden",
    isolation: "isolate",
    boxShadow: "inset 0 0 0 1px rgba(110, 231, 183, 0.12)",
    "& .art": {
      position: "absolute",
      inset: 0,
      zIndex: -1,
      // zoom in on the orb and the bear
      background: `url('${SHOP_HERO}') 88% 42% / 175% auto no-repeat, #06291f`,
      transition: "background-position 0.6s cubic-bezier(.22,1,.36,1)",
    },
    "& .art::after": {
      content: '""',
      position: "absolute",
      inset: 0,
      background: "linear-gradient(90deg, #041f17 0%, rgba(4, 31, 23, 0.92) 42%, rgba(4, 31, 23, 0.2) 75%, transparent 100%)",
    },
    _hover: { "& .art": { backgroundPosition: "86% 40%" } },
    "& .content": { display: "flex", flexDirection: "column", gap: "8px", maxWidth: "540px", padding: "28px 32px", color: "#fff" },
    "& h2": { margin: 0, fontSize: "24px", fontWeight: 800, letterSpacing: "-0.01em" },
    "& p": { margin: 0, fontSize: "14px", lineHeight: 1.55, color: "rgba(236, 253, 245, 0.8)" },
    "& .more": {
      display: "inline-flex",
      alignItems: "center",
      gap: "2px",
      padding: 0,
      border: "none",
      background: "none",
      cursor: "pointer",
      font: "inherit",
      fontWeight: 700,
      color: "#6ee7b7",
      verticalAlign: "bottom",
      "& span": { transition: "transform 0.2s" },
      _hover: { textDecoration: "underline", "& span": { transform: "translateX(2px)" } },
    },
  },
});
