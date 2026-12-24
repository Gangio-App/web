import { For, Match, Show, Switch, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import type { ShopItem } from "@revolt/common/lib/gangio";

import { boltPaths, drawBolt } from "./lightning";

/** Costumes with a banner of their own. Art comes from art/characters/v5 (banner.py, ink.py, brush.py) */
export const COSTUME_BANNERS = ["room-top-samurai", "room-top-viking", "room-top-ottoman"] as const;
type Look = "samurai" | "viking" | "ottoman";

/** Colour around a strike: red over the ink, blue over the sea, gold over the palace */
const STRIKE: Record<Look, string> = { samurai: "255, 70, 48", viking: "90, 200, 255", ottoman: "255, 202, 86" };

/**
 * A whole little world for one costume. Its layers slide with the pointer,
 * ravens cross the sky, and every few seconds lightning lights it all up.
 * Nothing runs while it is off screen or for people who prefer less motion.
 */
export function CostumeBanner(props: {
  item: ShopItem;
  price: number;
  owned: boolean;
  wearing: boolean;
  busy: boolean;
  onBuy: () => void;
  onWear: (on: boolean) => void;
  onDetails: () => void;
}) {
  const { t } = useLingui();
  const look = () => props.item.id.split("-")[2] as Look;
  const art = (layer: string) => `/rooms/banners/${look()}-${layer}.webp`;
  const [live, setLive] = createSignal(false);
  let root!: HTMLElement;
  let sky!: HTMLCanvasElement;
  let leaning = 0;
  let striking = 0;
  let next: ReturnType<typeof setTimeout> | undefined;

  function lean(e: PointerEvent) {
    if (e.pointerType !== "mouse") return;
    cancelAnimationFrame(leaning);
    leaning = requestAnimationFrame(() => {
      const r = root.getBoundingClientRect();
      root.style.setProperty("--x", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
      root.style.setProperty("--y", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
    });
  }
  function rest() {
    cancelAnimationFrame(leaning);
    root.style.setProperty("--x", "0");
    root.style.setProperty("--y", "0");
  }

  /** One bolt: it shoots down, dims, flares up once more and is gone */
  function strike() {
    cancelAnimationFrame(striking);
    const pen = sky.getContext("2d");
    if (!pen || !sky.clientWidth) return;
    const w = (sky.width = sky.clientWidth);
    const h = (sky.height = sky.clientHeight);
    // beside the character, never through the words
    const side = Math.random() < 0.5 ? 0.5 + Math.random() * 0.12 : 0.9 + Math.random() * 0.08;
    const paths = boltPaths(w * (side + 0.05), w * side, h * 0.9);
    const start = performance.now();
    const step = (now: number) => {
      const ms = now - start;
      pen.clearRect(0, 0, w, h);
      if (ms > 720) {
        root.style.setProperty("--flash", "0");
        return;
      }
      const power = ms < 90 ? 1 : ms < 170 ? 0.35 : ms < 230 ? 0.9 : Math.max(0, 1 - (ms - 230) / 490) * 0.9;
      drawBolt(pen, paths, Math.min(1, ms / 70), power, STRIKE[look()]);
      root.style.setProperty("--flash", power.toFixed(2));
      striking = requestAnimationFrame(step);
    };
    striking = requestAnimationFrame(step);
  }
  function storm(first: number) {
    clearTimeout(next);
    next = setTimeout(() => {
      strike();
      storm(4500 + Math.random() * 4000);
    }, first);
  }
  function calm() {
    clearTimeout(next);
    cancelAnimationFrame(striking);
    root.style.setProperty("--flash", "0");
  }

  onMount(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver(
      ([e]) => {
        setLive(e.isIntersecting);
        if (e.isIntersecting) storm(700);
        else calm();
      },
      { threshold: 0.25 },
    );
    seen.observe(root);
    onCleanup(() => seen.disconnect());
  });
  onCleanup(() => {
    cancelAnimationFrame(leaning);
    calm();
  });

  return (
    <World ref={root} data-look={look()} data-live={live() ? "" : undefined} onPointerMove={lean} onPointerLeave={rest}>
      <img class="layer back" src={art("back")} alt="" loading="lazy" draggable={false} />
      <span class="behind" aria-hidden="true">
        <img class="disc" src={art("disc")} alt="" loading="lazy" draggable={false} />
        <Show when={look() === "viking"}>
          <img class="ring" src={art("ring")} alt="" loading="lazy" draggable={false} />
        </Show>
      </span>
      <Show when={look() === "samurai"}>
        <span class="mist slow" aria-hidden="true" />
      </Show>
      <canvas ref={sky} class="sky" aria-hidden="true" />
      <span class="ravens" aria-hidden="true">
        <For each={look() === "samurai" ? [0, 1, 2, 3] : [0, 1]}>{() => <i><b /></i>}</For>
      </span>
      <button type="button" class="hero" aria-label={t`See ${props.item.name}`} onClick={() => props.onDetails()}>
        <img src={art("hero")} alt="" loading="lazy" draggable={false} />
      </button>
      <Switch>
        <Match when={look() === "samurai"}>
          <span class="mist" aria-hidden="true" />
        </Match>
        <Match when={look() === "viking"}>
          <img class="layer front" src={art("front")} alt="" loading="lazy" draggable={false} />
        </Match>
        <Match when={look() === "ottoman"}>
          <img class="layer front" src={art("front")} alt="" loading="lazy" draggable={false} />
        </Match>
      </Switch>
      <Bits kind={look()} />
      <span class="shade" />
      <span class="flash" />
      <div class="text">
        <h2>
          <img src={art("title")} alt={props.item.name} loading="lazy" draggable={false} />
          <img class="mark" src={art("mark")} alt="" loading="lazy" draggable={false} />
        </h2>
        <p>
          <Switch>
            <Match when={look() === "samurai"}>
              <Trans>Lacquered armor, a horned helmet and a katana on your back.</Trans>
            </Match>
            <Match when={look() === "viking"}>
              <Trans>Fur, leather and iron, with a round shield on your back.</Trans>
            </Match>
            <Match when={look() === "ottoman"}>
              <Trans>Crimson velvet, gold clasps and an emerald sash fit for the palace.</Trans>
            </Match>
          </Switch>
        </p>
        <Show
          when={props.owned}
          fallback={
            <button type="button" class="get" disabled={props.busy} onClick={() => props.onBuy()}>
              <Trans>Get the costume</Trans>
              <span class="price">
                <GangCoin size={18} />
                {props.price.toLocaleString()}
              </span>
            </button>
          }
        >
          <button type="button" class="get" disabled={props.busy} onClick={() => props.onWear(!props.wearing)}>
            <Show when={props.wearing} fallback={<Trans>Wear it</Trans>}>
              <Trans>Take it off</Trans>
            </Show>
          </button>
        </Show>
      </div>
    </World>
  );
}

/** Embers or snow. The places are fixed, so nothing jumps when the page redraws */
function Bits(props: { kind: Look }) {
  return (
    <span class="bits" aria-hidden="true">
      {Array.from({ length: 18 }, (_, i) => {
        const r = (n: number) => Math.abs(Math.sin((i + 1) * n)) % 1;
        const s = (props.kind === "samurai" ? 2 : 3) + r(7.1) * (props.kind === "samurai" ? 4 : 5);
        return (
          <i
            style={{
              left: `${(r(12.9898) * 100).toFixed(1)}%`,
              width: `${s.toFixed(1)}px`,
              height: `${s.toFixed(1)}px`,
              "animation-duration": `${(6 + r(3.7) * 7).toFixed(1)}s`,
              "animation-delay": `${(-r(5.3) * 13).toFixed(1)}s`,
            }}
          />
        );
      })}
    </span>
  );
}

const slide = "transform 0.5s cubic-bezier(.22,1,.36,1)";

const World = styled("section", {
  base: {
    "--x": 0,
    "--y": 0,
    "--flash": 0,
    // the character stands here; the sun, the moon and the runes follow
    "--at": "79%",
    position: "relative",
    height: "clamp(320px, 36cqw, 450px)",
    borderRadius: "24px",
    overflow: "hidden",
    isolation: "isolate",
    color: "#fff",
    background: "#120f11",
    "&[data-look=viking]": { background: "#0a1740" },
    "&[data-look=ottoman]": { background: "#230910" },
    // every layer is a bit bigger than the banner, so there is room to slide
    "& .layer": {
      position: "absolute",
      inset: "-3% -2.5%",
      width: "105%",
      height: "106%",
      maxWidth: "none",
      objectFit: "cover",
      pointerEvents: "none",
      transition: slide,
    },
    "& .back": { transform: "translate3d(calc(var(--x) * -14px), calc(var(--y) * -8px), 0)", filter: "brightness(calc(1 + var(--flash) * 0.35))" },
    "& .front": { transform: "translate3d(calc(var(--x) * 34px), calc(var(--y) * 12px), 0)", filter: "brightness(calc(1 + var(--flash) * 0.3))" },
    "& .behind": {
      position: "absolute",
      left: "var(--at)",
      top: "47%",
      height: "122%",
      aspectRatio: "1",
      translate: "-50% -50%",
      transform: "translate3d(calc(var(--x) * -6px), calc(var(--y) * -4px), 0)",
      transition: slide,
      pointerEvents: "none",
    },
    "& .disc, & .ring": { position: "absolute", inset: 0, width: "100%", height: "100%" },
    "& .ring": { animation: "gangioTurn 80s linear infinite", filter: "brightness(calc(1 + var(--flash) * 0.9))", opacity: "calc(0.82 + var(--flash) * 0.18)" },
    "& .sky": { position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" },
    "& .mist": {
      position: "absolute",
      left: 0,
      bottom: "-4%",
      width: "200%",
      height: "46%",
      background: "url(/rooms/banners/ink-mist.webp) 0 0 / 50% 100% repeat-x",
      animation: "gangioDrift 46s linear infinite",
      pointerEvents: "none",
    },
    "& .mist.slow": { height: "78%", opacity: 0.55, animationDuration: "90s", animationDirection: "reverse" },
    "& .ravens i": { position: "absolute", left: 0, top: "16%", width: "100%", animation: "gangioRavenFly 17s linear infinite", pointerEvents: "none" },
    "& .ravens b": {
      display: "block",
      width: "84px",
      height: "84px",
      background: "url(/rooms/banners/raven.webp) 0 0 / 800% 100%",
      animation: "gangioRavenFlap 0.62s steps(8) infinite",
    },
    "& .ravens i:nth-child(2)": { top: "42%", animationDuration: "21s", animationDelay: "-8s", scale: "0.99", "& b": { width: "58px", height: "58px", animationDuration: "0.55s" } },
    "& .ravens i:nth-child(3)": { top: "8%", animationDuration: "25s", animationDelay: "-15s", "& b": { width: "46px", height: "46px", animationDuration: "0.5s" } },
    "& .ravens i:nth-child(4)": { top: "60%", animationDuration: "19s", animationDelay: "-4s", "& b": { width: "68px", height: "68px", animationDuration: "0.58s" } },
    "& .hero": {
      position: "absolute",
      left: "var(--at)",
      top: "-4%",
      height: "112%",
      padding: 0,
      border: "none",
      background: "none",
      cursor: "pointer",
      translate: "-50% 0",
      transform: "translate3d(calc(var(--x) * 16px), calc(var(--y) * 6px), 0)",
      transition: slide,
    },
    "& .hero img": {
      display: "block",
      height: "100%",
      width: "auto",
      maxWidth: "none",
      transformOrigin: "50% 92%",
      filter: "brightness(calc(1 + var(--flash) * 0.28))",
      animation: "gangioHeroBreathe 3.6s ease-in-out infinite",
    },
    "& .hero:focus-visible": { outline: "3px solid #fff", outlineOffset: "-8px", borderRadius: "18px" },
    // calm behind the words
    "& .shade": { position: "absolute", inset: 0, pointerEvents: "none", background: "linear-gradient(90deg, rgba(10, 8, 9, 0.6), rgba(10, 8, 9, 0) 50%)" },
    "&[data-look=viking] .shade": { background: "linear-gradient(90deg, rgba(4, 10, 34, 0.86), rgba(4, 10, 34, 0) 58%)" },
    "& .flash": { position: "absolute", inset: 0, pointerEvents: "none", background: "#fff", opacity: "calc(var(--flash) * 0.12)" },
    "& .text": {
      position: "absolute",
      left: "clamp(20px, 4cqw, 52px)",
      top: "50%",
      width: "min(41%, 490px)",
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
      gap: "16px",
      translate: "0 -50%",
      pointerEvents: "none",
      "& button": { pointerEvents: "auto" },
    },
    "& h2": { position: "relative", margin: 0, width: "100%" },
    "&[data-look=viking] h2": { width: "86%" },
    "& h2 img": { display: "block", width: "100%" },
    // a red stamp at the end of the brush strokes, or carved runes under the gold
    "& h2 .mark": { position: "absolute", left: "99%", top: "-22%", width: "15%", rotate: "4deg" },
    "&[data-look=viking] h2 .mark": { position: "static", width: "46%", margin: "4px 0 -4px -1%", rotate: "none", animation: "gangioRuneGlow 3.4s ease-in-out infinite" },
    "& p": { margin: 0, maxWidth: "390px", fontSize: "15.5px", fontWeight: 600, lineHeight: 1.45, textWrap: "balance", textShadow: "0 1px 6px rgba(8, 4, 8, 0.7)" },
    "& .get": {
      display: "inline-flex",
      alignItems: "center",
      gap: "12px",
      height: "46px",
      padding: "0 8px 0 20px",
      border: "none",
      borderRadius: "13px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "15px",
      fontWeight: 800,
      color: "#fff",
      background: "#d3221f",
      boxShadow: "0 4px 0 #7f100f",
      transition: "transform 0.12s, box-shadow 0.12s, background 0.15s",
      _hover: { background: "#e5302b" },
      _active: { transform: "translateY(3px)", boxShadow: "0 1px 0 #7f100f" },
      _focusVisible: { outline: "3px solid #fff", outlineOffset: "3px" },
      _disabled: { opacity: 0.7, cursor: "default" },
      "&:not(:has(.price))": { paddingRight: "20px" },
    },
    "&[data-look=viking] .get": { color: "#1a1408", background: "#ffc85c", boxShadow: "0 4px 0 #a86d12", _hover: { background: "#ffd57f" } },
    "& .price": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      height: "32px",
      padding: "0 11px 0 8px",
      borderRadius: "8px",
      fontFamily: "var(--fonts-monospace, ui-monospace, monospace)",
      color: "#fff",
      background: "#1a1214",
    },
    "&[data-look=viking] .price": { background: "#0c1f4d" },
    "& .bits": { position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" },
    "& .bits i": { position: "absolute", bottom: "-10px", borderRadius: "50%", background: "#ff5a36", animation: "gangioEmberRise linear infinite" },
    "&[data-look=viking] .bits i": { bottom: "auto", top: "-10px", background: "#fff", opacity: 0.85, animationName: "gangioSnowFall" },
    // off screen everything holds still
    "&:not([data-live]) :is(.ring, .mist, .ravens i, .ravens b, .bits i, .hero img, .mark)": { animationPlayState: "paused" },
    // phones: the character on top, the words below it
    "@media (max-width: 760px)": {
      "--at": "50%",
      height: "490px",
      borderRadius: "20px",
      "& .back": { objectPosition: "66% 50%" },
      "& .front": { inset: "auto -2.5% 28%", height: "46%" },
      "& .behind": { top: "152px", height: "340px" },
      "& .hero": { top: "8px", height: "310px" },
      "& .mist": { bottom: "24%", height: "34%", width: "500%" },
      "& .shade, &[data-look=viking] .shade": { background: "linear-gradient(0deg, #120f11 34%, rgba(18, 15, 17, 0) 62%)" },
      "&[data-look=viking] .shade": { background: "linear-gradient(0deg, #0a1740 34%, rgba(10, 23, 64, 0) 62%)" },
      "& .text": { left: "18px", right: "18px", top: "auto", bottom: "20px", width: "auto", alignItems: "center", gap: "11px", textAlign: "center", translate: "none" },
      "& h2": { width: "min(76%, 270px)" },
      "&[data-look=viking] h2 .mark": { margin: "2px auto -4px" },
    },
    "@media (prefers-reduced-motion: reduce)": {
      "& .bits, & .ravens i:nth-child(n + 2)": { display: "none" },
      "& .ravens i": { left: "56%" },
      "& .layer, & .hero, & .behind": { transform: "none" },
      "& .ring, & .mist, & .ravens i, & .ravens b, & .hero img, & .mark": { animation: "none!" },
    },
  },
});
