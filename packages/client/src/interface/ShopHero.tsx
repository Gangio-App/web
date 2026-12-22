import { JSX, Show, onCleanup, onMount } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

const ART = "/assets/web/shop/";
const COIN = "/assets/web/gang-coin.svg";

/**
 * Top of the Gang Shop and the Gang Coins pages: the homepage's purple sky,
 * poster title on the left and a floating scene on the right that leans toward
 * the pointer. Runs edge to edge and fades into the page below.
 */
export function ShopHero(props: {
  title: JSX.Element;
  lead?: JSX.Element;
  /** What floats on the right; classes `near`, `mid` and `far` set how much each piece moves */
  scene: JSX.Element;
  balance?: JSX.Element;
  genesis?: boolean;
  onGenesis?: () => void;
  actions?: JSX.Element;
}) {
  let stage!: HTMLDivElement;
  onMount(() => {
    if (matchMedia("(prefers-reduced-motion: reduce), (pointer: coarse)").matches) return;
    const move = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      stage.style.setProperty("--px", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
      stage.style.setProperty("--py", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
    };
    stage.addEventListener("pointermove", move);
    onCleanup(() => stage.removeEventListener("pointermove", move));
  });

  return (
    <Stage ref={stage}>
      <div class="sky" aria-hidden="true">
        <img class="stars" src={`${ART}stars.svg`} alt="" draggable={false} />
        <svg class="orbit" viewBox="0 0 600 400" fill="none">
          <ellipse cx="300" cy="200" rx="286" ry="120" transform="rotate(-18 300 200)" stroke="#fff" stroke-opacity=".28" stroke-width="1.5" />
        </svg>
      </div>
      <div class="inner">
        <div class="copy">
          <h1>{props.title}</h1>
          <Show when={props.lead}>
            <p>{props.lead}</p>
          </Show>
          <div class="row">
            {props.actions}
            <Show when={props.balance !== undefined}>
              <span class="wallet">
                <img src={COIN} alt="" />
                {props.balance}
              </span>
            </Show>
          </div>
          <Show when={props.genesis}>
            <button class="genesis" onClick={() => props.onGenesis?.()}>
              <img src="/assets/badges/genesis-tier-1.svg" alt="" />
              <Trans>Genesis · 10% off applied</Trans>
            </button>
          </Show>
        </div>
        <div class="scene">{props.scene}</div>
      </div>
    </Stage>
  );
}

/** A picture from the shop's artwork folder, for hero scenes */
export function SceneArt(props: { name: string; class: string }) {
  return (
    <span class={props.class} aria-hidden="true">
      <img src={`${ART}${props.name}.webp`} alt="" draggable={false} />
    </span>
  );
}

const Stage = styled("div", {
  base: {
    "--px": "0",
    "--py": "0",
    containerType: "inline-size",
    position: "relative",
    isolation: "isolate",
    flexShrink: 0,
    color: "#fff",

    "& .sky": {
      position: "absolute",
      inset: "0 0 -90px 0",
      zIndex: -1,
      overflow: "hidden",
      background:
        "radial-gradient(46% 70% at 74% 58%, #8a66ff 0%, transparent 100%), linear-gradient(180deg, #24135f 0%, #4a2cbf 58%, #3b2299 100%)",
      maskImage: "linear-gradient(180deg, #000 62%, transparent 100%)",
      pointerEvents: "none",
    },
    "& .stars": { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 0.8 },
    "& .orbit": { position: "absolute", right: "2%", top: "4%", width: "52%", height: "86%" },

    "& .inner": {
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.05fr)",
      alignItems: "center",
      gap: "24px",
      maxWidth: "1264px",
      minHeight: "372px",
      margin: "0 auto",
      padding: "28px 24px 36px",
    },
    "& .copy": { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "14px", minWidth: 0 },
    "& .copy > *": { animation: "gangioRise 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) backwards" },
    "& .copy > :nth-child(2)": { animationDelay: "0.07s" },
    "& .copy > :nth-child(3)": { animationDelay: "0.14s" },
    "& .copy > :nth-child(4)": { animationDelay: "0.2s" },
    "& h1": {
      margin: 0,
      maxWidth: "100%",
      fontFamily: "\"Boldonse\", var(--fonts-primary, sans-serif)",
      fontSize: "clamp(36px, 6cqw, 70px)",
      fontWeight: 400,
      lineHeight: 1.3,
      textTransform: "uppercase",
      textWrap: "balance",
      overflowWrap: "break-word",
    },
    "& p": { margin: 0, maxWidth: "42ch", fontSize: "16px", lineHeight: 1.5, color: "#e2dbff" },
    "& .row": { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px", marginTop: "4px" },
    "& .cta, & .alt": {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "8px",
      minHeight: "46px",
      padding: "8px 22px",
      border: "none",
      borderRadius: "14px",
      font: "inherit",
      fontSize: "15px",
      fontWeight: 800,
      cursor: "pointer",
      transition: "transform 0.14s cubic-bezier(.23, 1, .32, 1), box-shadow 0.14s, background 0.15s",
    },
    // the homepage's buttons: a solid lip they press down into
    "& .cta": {
      color: "#23134f",
      background: "#fff",
      boxShadow: "0 4px 0 #bdaaf5",
      _hover: { transform: "translateY(-1px)", boxShadow: "0 5px 0 #bdaaf5" },
      _active: { transform: "translateY(3px)", boxShadow: "0 1px 0 #bdaaf5" },
    },
    "& .alt": {
      color: "#fff",
      background: "#2a1670",
      boxShadow: "0 4px 0 #1b0d4d, inset 0 0 0 1px rgba(255, 255, 255, 0.12)",
      _hover: { transform: "translateY(-1px)", background: "#321c82" },
      _active: { transform: "translateY(3px)", boxShadow: "0 1px 0 #1b0d4d, inset 0 0 0 1px rgba(255, 255, 255, 0.12)" },
    },
    "& .alt img": { width: "20px", height: "20px" },
    "& .wallet": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      padding: "0 6px",
      fontSize: "19px",
      fontWeight: 900,
      fontVariantNumeric: "tabular-nums",
    },
    "& .wallet img": { width: "26px", height: "26px" },
    "& .genesis": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      padding: 0,
      border: "none",
      background: "none",
      font: "inherit",
      fontSize: "13.5px",
      fontWeight: 700,
      color: "#e2dbff",
      cursor: "pointer",
      _hover: { color: "#fff" },
    },
    "& .genesis img": { width: "20px", height: "20px", borderRadius: "5px" },

    "& .scene": { position: "relative", height: "300px" },
    "& .scene > span > img": { display: "block", width: "100%", height: "auto" },
    "& .scene > *": {
      position: "absolute",
      transition: "translate 0.6s cubic-bezier(0.2, 0.8, 0.2, 1)",
    },
    "& .scene .near": { translate: "calc(var(--px) * 26px) calc(var(--py) * 18px)" },
    "& .scene .mid": { translate: "calc(var(--px) * 12px) calc(var(--py) * 8px)" },
    "& .scene .far": { translate: "calc(var(--px) * -14px) calc(var(--py) * -10px)" },
    "& .scene .bob > *": { animation: "gangioBob 5s ease-in-out infinite" },
    "& .scene .bob.late > *": { animationDelay: "-2.4s" },

    "& .scene .chest": { left: "14%", bottom: "-34px", width: "min(66%, 390px)" },
    "& .scene .ghost": { right: "-2%", top: "-14px", width: "min(38%, 220px)" },
    "& .scene .coin-a": { left: "-2%", top: "4px", width: "min(20%, 108px)" },
    "& .scene .coin-b": { left: "2%", bottom: "4px", width: "min(16%, 84px)" },

    // your card in the featured set, tilted like the homepage's screen
    "& .scene .set": { left: "12%", top: "-6px", rotate: "-4deg", transformOrigin: "0 50%", scale: "1.08" },
    "& .scene .shop-ghost": { right: "-3%", bottom: "-30px", width: "min(34%, 200px)" },
    "& .scene .coin-c": { right: "8%", top: "-8px", width: "min(17%, 92px)" },

    "@container (max-width: 820px)": {
      "& .inner": { gridTemplateColumns: "minmax(0, 1fr) minmax(0, 0.9fr)", minHeight: "300px", gap: "12px" },
      "& .scene": { height: "250px" },
      "& .scene .set": { scale: "0.76", left: "4%", top: "-10px" },
      "& .scene .chest": { left: "6%", width: "78%", bottom: "-6px" },
      "& .scene .ghost, & .scene .shop-ghost": { width: "36%" },
    },
    "@container (max-width: 560px)": {
      "& .inner": { display: "flex", flexDirection: "column-reverse", alignItems: "stretch", gap: "6px", minHeight: 0, padding: "14px 16px 26px" },
      "& .scene": { height: "176px" },
      "& .scene .set": { scale: "0.62", left: "4%", top: "-44px" },
      "& .scene .shop-ghost": { width: "142px", right: 0, bottom: "-12px" },
      "& .scene .chest": { width: "210px", left: "8%", bottom: "-14px" },
      "& .scene .ghost": { width: "116px", right: 0, top: 0 },
      "& .scene .coin-a": { width: "54px" },
      "& .scene .coin-b, & .scene .coin-c": { width: "48px" },
      "& .orbit": { width: "96%", height: "50%", top: 0 },
      "& h1": { fontSize: "clamp(30px, 10.5cqw, 50px)" },
      "& p": { fontSize: "15px" },
    },
    "@media (prefers-reduced-motion: reduce)": { "& *": { animation: "none !important" } },
  },
});
