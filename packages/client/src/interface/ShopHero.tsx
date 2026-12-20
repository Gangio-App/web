import "./shopHeader.css";
import { JSX, Show, onCleanup, onMount } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

// same silk artwork as the Genesis page, so the two read as one family
const ART = "/assets/web/genesis_page/genesis_page_header_bg.webp";
const COIN = "/assets/web/gang-coin.svg";

/**
 * Top of the Gang Shop: the silk artwork edge to edge, a Gang Coin floating
 * in 3D that turns toward the pointer, your wallet and the daily countdown in
 * glass. Fades into the shop below.
 */
export function ShopHero(props: {
  balance: JSX.Element;
  clock?: JSX.Element;
  genesis?: boolean;
  onGenesis?: () => void;
  /** Other pages (Gang Coins) reuse the hero with their own words and buttons */
  title?: JSX.Element;
  lead?: JSX.Element;
  actions?: JSX.Element;
}) {
  let stage!: HTMLDivElement;
  onMount(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const move = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      stage.style.setProperty("--px", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
      stage.style.setProperty("--py", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
    };
    stage.addEventListener("pointermove", move);
    onCleanup(() => stage.removeEventListener("pointermove", move));
  });

  return (
    <Stage ref={stage} data-shop-header={props.title == null ? "" : undefined}>
      <div class="art" aria-hidden="true">
        <img src={ART} alt="" draggable={false} />
        <span class="vignette" />
      </div>

      <div class="scene" aria-hidden="true">
        <span class="floor" />
        <div class="coin">
          <img src={COIN} alt="" draggable={false} />
          <span class="glare" />
        </div>
      </div>

      <div class="copy">
        <h1>{props.title ?? <Trans>Gang Shop</Trans>}</h1>
        <p class="lead">
          {props.lead ?? <Trans>Customize your profile with avatar frames, name styles and typing effects.</Trans>}
        </p>
        <div class="chips">
          <span class="wallet">
            <img src={COIN} alt="" />
            {props.balance}
          </span>
          <Show when={props.clock}>
            <span class="clock">
              <Symbol size={17}>schedule</Symbol>
              <Trans>New picks in</Trans>
              <b>{props.clock}</b>
            </span>
          </Show>
          {props.actions}
          <Show when={props.genesis}>
            <button class="genesis" onClick={props.onGenesis}>
              <img src="/assets/badges/genesis-tier-1.svg" alt="" />
              <Trans>Genesis · 10% off applied</Trans>
            </button>
          </Show>
        </div>
      </div>
    </Stage>
  );
}

const Stage = styled("div", {
  base: {
    "--px": "0",
    "--py": "0",
    position: "relative",
    isolation: "isolate",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    margin: "0 -24px 8px",
    padding: "40px 24px 36px",
    textAlign: "center",
    color: "#fff",

    "& .art": {
      position: "absolute",
      inset: "0 0 -70px 0",
      zIndex: -1,
      overflow: "hidden",
      maskImage: "linear-gradient(180deg, #000 55%, transparent 100%)",
      pointerEvents: "none",
    },
    "& .art img": {
      width: "100%",
      height: "100%",
      objectFit: "cover",
      objectPosition: "50% 35%",
      transform: "translate(calc(var(--px) * -18px), calc(var(--py) * -12px)) scale(1.08)",
      transition: "transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1)",
      animation: "gangioHeroBreath 22s ease-in-out infinite alternate",
    },
    "& .vignette": {
      position: "absolute",
      inset: 0,
      background: "radial-gradient(ellipse 60% 70% at 50% 40%, transparent 30%, rgba(5, 4, 20, 0.55) 100%)",
    },

    "& .scene": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      width: "200px",
      height: "170px",
      perspective: "700px",
    },
    "& .floor": {
      position: "absolute",
      bottom: "6px",
      width: "130px",
      height: "22px",
      borderRadius: "50%",
      background: "#7C5CFF",
      opacity: 0.6,
      filter: "blur(20px)",
      animation: "gangioShadowBreath 5s ease-in-out infinite",
    },
    "& .coin": {
      position: "relative",
      width: "124px",
      height: "124px",
      borderRadius: "50%",
      transformStyle: "preserve-3d",
      transform: "rotateX(calc(var(--py) * -24deg + 6deg)) rotateY(calc(var(--px) * 34deg - 12deg))",
      transition: "transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1)",
      filter: "drop-shadow(0 26px 30px rgba(5, 4, 20, 0.65))",
      animation: "gangioBadgePop 0.9s cubic-bezier(0.2, 0.9, 0.3, 1.2) 0.1s both",
    },
    "& .coin img": { width: "100%", height: "100%", display: "block", objectFit: "contain" },
    "& .glare": {
      position: "absolute",
      inset: "8%",
      borderRadius: "50%",
      background:
        "radial-gradient(circle at calc(30% + var(--px) * 60%) calc(22% + var(--py) * 50%), rgba(255,255,255,0.5), transparent 50%)",
      mixBlendMode: "soft-light",
      pointerEvents: "none",
    },

    "& .copy": {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "12px",
      maxWidth: "640px",
      filter: "drop-shadow(0 2px 10px rgba(5, 4, 20, 0.6))",
    },
    "& .copy > *": { animation: "gangioRise 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) backwards" },
    "& .copy > :nth-child(2)": { animationDelay: "0.08s" },
    "& .copy > :nth-child(3)": { animationDelay: "0.16s" },
    "& h1": {
      margin: 0,
      fontFamily: "\"Boldonse\", var(--fonts-primary, sans-serif)",
      fontSize: "clamp(34px, 6vw, 62px)",
      fontWeight: 400,
      lineHeight: 1.25,
      letterSpacing: "0.01em",
      textTransform: "uppercase",
    },
    "& .lead": { margin: 0, maxWidth: "500px", fontSize: "15.5px", lineHeight: 1.55, color: "rgba(255, 255, 255, 0.82)" },
    "& .chips": { display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "8px", marginTop: "6px" },
    "& .chips > *": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "40px",
      padding: "0 16px",
      border: "none",
      borderRadius: "999px",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      color: "#fff",
      background: "rgba(255, 255, 255, 0.09)",
      backdropFilter: "blur(14px)",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.13)",
    },
    "& .wallet": { fontSize: "17px !important", fontWeight: "900 !important", fontVariantNumeric: "tabular-nums" },
    "& .wallet img": { width: "22px", height: "22px" },
    "& .clock b": { fontVariantNumeric: "tabular-nums", fontWeight: 900 },
    "& .genesis": { cursor: "pointer", transition: "background 0.15s", _hover: { background: "rgba(139, 108, 255, 0.3)" } },
    "& .genesis img": { width: "20px", height: "20px", borderRadius: "5px" },
    "& .chips > .cta": {
      cursor: "pointer",
      color: "#0b0a14",
      background: "#fff",
      backdropFilter: "none",
      boxShadow: "none",
      transition: "transform 0.12s, background 0.15s",
      _hover: { background: "#ecebf3" },
      _active: { transform: "scale(0.97)" },
    },

    "@media (prefers-reduced-motion: reduce)": { "& *": { animation: "none !important" } },
  },
});
