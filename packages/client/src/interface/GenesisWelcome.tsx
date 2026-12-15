import { For, Show, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { GenesisIcon } from "@revolt/app/interface/GenesisIcon";
import { useClient } from "@revolt/client";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

const GENESIS_BADGE = "/assets/badges/genesis-tier-1.svg";
// the badge's own colours, plus our accent and green
const CONFETTI = ["#ff2fb3", "#a855f7", "#7c3aed", "#10b981", "#ffffff", "#f472b6", "#c084fc"];

/**
 * Confetti on a canvas: two cannons from the bottom corners, then a soft
 * shower from the top. Skipped for people who ask for less motion.
 */
function Confetti() {
  let canvas!: HTMLCanvasElement;
  let frame = 0;

  onMount(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const ratio = window.devicePixelRatio || 1;
    const resize = () => {
      canvas.width = innerWidth * ratio;
      canvas.height = innerHeight * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    addEventListener("resize", resize);
    onCleanup(() => removeEventListener("resize", resize));

    type P = { x: number; y: number; vx: number; vy: number; a: number; va: number; w: number; h: number; c: string; life: number; round: boolean };
    const parts: P[] = [];
    const make = (x: number, y: number, angle: number, spread: number, speed: number, n: number) => {
      for (let i = 0; i < n; i++) {
        const dir = angle + (Math.random() - 0.5) * spread;
        const v = speed * (0.55 + Math.random() * 0.6);
        parts.push({
          x,
          y,
          vx: Math.cos(dir) * v,
          vy: Math.sin(dir) * v,
          a: Math.random() * Math.PI,
          va: (Math.random() - 0.5) * 0.3,
          w: 6 + Math.random() * 6,
          h: 9 + Math.random() * 8,
          c: CONFETTI[(Math.random() * CONFETTI.length) | 0],
          life: 1,
          round: Math.random() < 0.25,
        });
      }
    };

    const W = () => innerWidth;
    const H = () => innerHeight;
    // cannons
    make(0, H(), -Math.PI / 3.2, 0.7, 19, 110);
    make(W(), H(), -Math.PI + Math.PI / 3.2, 0.7, 19, 110);
    // a second, smaller round a moment later, then a shower from the top
    const later = [
      setTimeout(() => {
        make(W() * 0.2, H(), -Math.PI / 2.4, 0.6, 16, 50);
        make(W() * 0.8, H(), -Math.PI + Math.PI / 2.4, 0.6, 16, 50);
      }, 450),
      setTimeout(() => {
        for (let i = 0; i < 70; i++) make(Math.random() * W(), -20, Math.PI / 2, 0.4, 3, 1);
      }, 900),
    ];
    onCleanup(() => later.forEach(clearTimeout));

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(2, (now - last) / 16.67);
      last = now;
      ctx.clearRect(0, 0, W(), H());
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.vy += 0.32 * dt;
        p.vx *= Math.pow(0.985, dt);
        p.vy *= Math.pow(0.985, dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.a += p.va * dt;
        if (p.y > H() + 40) p.life -= 0.05 * dt;
        if (p.vy > 0) p.life -= 0.004 * dt;
        if (p.life <= 0) {
          parts.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        // fake 3D flip: squash the width as it spins
        ctx.scale(Math.cos(p.a * 2), 1);
        ctx.fillStyle = p.c;
        if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.w / 2.4, 0, Math.PI * 2);
          ctx.fill();
        } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (parts.length) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  });
  onCleanup(() => cancelAnimationFrame(frame));

  return <canvas ref={canvas} class="confetti" />;
}

export type WelcomeInfo = {
  trialing: boolean;
  until: string | null;
  monthlyCoins: number;
  boostSlots: number;
};

/**
 * Full-screen welcome after someone buys Genesis: confetti, the badge, and
 * every perk they just unlocked, one after another.
 */
export function GenesisWelcome(props: {
  info: WelcomeInfo;
  onClose: () => void;
  onBoost: () => void;
  onShop: () => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const me = () => client().user;

  const onKey = (e: KeyboardEvent) => e.key === "Escape" && props.onClose();
  onMount(() => document.addEventListener("keydown", onKey));
  onCleanup(() => document.removeEventListener("keydown", onKey));

  const until = () =>
    props.info.until
      ? new Date(props.info.until).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })
      : undefined;

  // the order cards rise in
  const DELAY = 900;
  const STEP = 110;

  return (
    <Portal>
      <Stage>
        <div class="backdrop" />
        <Confetti />
        <div class="scroll">
          <div class="inner">
            {/* badge with light behind it */}
            <div class="hero">
              <div class="rays" />
              <div class="glow" />
              <span class="ring" />
              <span class="ring" style={{ "animation-delay": "0.35s" }} />
              <span class="ring" style={{ "animation-delay": "0.7s" }} />
              <img class="badge" src={GENESIS_BADGE} alt="" draggable={false} />
            </div>

            <span class="eyebrow" style={{ "animation-delay": "0.45s" }}>
              <Show when={props.info.trialing} fallback={<Trans>Membership active</Trans>}>
                <Trans>Free month started</Trans>
              </Show>
            </span>
            <h1 style={{ "animation-delay": "0.55s" }}>
              <Trans>Welcome to Genesis, {me()?.displayName ?? me()?.username}!</Trans>
            </h1>
            <p class="lead" style={{ "animation-delay": "0.65s" }}>
              <Trans>Thank you for backing Gangio. Here's everything you just unlocked, ready to use right now.</Trans>
            </p>

            {/* how you look now */}
            <div class="you" style={{ "animation-delay": "0.75s" }}>
              <Avatar src={me()?.animatedAvatarURL} size={40} />
              <div class="who">
                <span class="name">
                  {me()?.displayName ?? me()?.username}
                  <GenesisIcon userId={me()?.id} size={18} />
                </span>
                <span class="sub">
                  <Trans>This is how you look to everyone now</Trans>
                </span>
              </div>
            </div>

            <div class="perks">
              <Perk
                i={0}
                delay={DELAY}
                step={STEP}
                art={<img src={GENESIS_BADGE} alt="" />}
                title={<Trans>Genesis badge</Trans>}
                text={<Trans>Next to your name in chat, the member list and your profile.</Trans>}
              />
              <Perk
                i={1}
                delay={DELAY}
                step={STEP}
                art={<img src="/assets/web/boosted.webp" alt="" />}
                title={<Trans>{props.info.boostSlots} server boosts</Trans>}
                text={<Trans>Put them on any servers you're in and move them whenever you like.</Trans>}
                action={
                  <button class="mini" onClick={props.onBoost}>
                    <Trans>Use them</Trans>
                  </button>
                }
              />
              <Perk
                i={2}
                delay={DELAY}
                step={STEP}
                art={<GangCoin size={30} />}
                title={<Trans>{props.info.monthlyCoins.toLocaleString()} Gang Coins every month</Trans>}
                text={
                  <Show
                    when={props.info.trialing}
                    fallback={<Trans>Your first coins are on their way to your wallet.</Trans>}
                  >
                    <Trans>They start with your first payment, after the free month.</Trans>
                  </Show>
                }
              />
              <Perk
                i={3}
                delay={DELAY}
                step={STEP}
                art={<Symbol size={26}>sell</Symbol>}
                title={<Trans>10% off in the Gang Shop</Trans>}
                text={<Trans>Every frame, name style and decoration costs less, starting now.</Trans>}
                action={
                  <button class="mini" onClick={props.onShop}>
                    <Trans>Open shop</Trans>
                  </button>
                }
              />
            </div>

            <div class="soon" style={{ "animation-delay": `${DELAY + STEP * 4 + 100}ms` }}>
              <span class="soonTitle">
                <Trans>Coming soon for members</Trans>
              </span>
              <div class="chips">
                <span>
                  <Symbol size={16}>upload_file</Symbol>
                  <Trans>500 MB uploads</Trans>
                </span>
                <span>
                  <Symbol size={16}>screen_share</Symbol>
                  <Trans>1440p 60 fps screen share</Trans>
                </span>
                <span>
                  <Symbol size={16}>text_fields</Symbol>
                  <Trans>Genesis name styles</Trans>
                </span>
              </div>
            </div>

            <div class="plan" style={{ "animation-delay": `${DELAY + STEP * 5 + 100}ms` }}>
              <Symbol size={18}>event</Symbol>
              <span>
                <Show when={until()} fallback={<Trans>Your membership is active.</Trans>}>
                  <Show
                    when={props.info.trialing}
                    fallback={<Trans>Renews on {until()}. Manage or cancel any time from the Genesis page.</Trans>}
                  >
                    <Trans>Free until {until()}. Cancel before then and you won't be charged.</Trans>
                  </Show>
                </Show>
              </span>
            </div>

            <div class="actions" style={{ "animation-delay": `${DELAY + STEP * 6 + 100}ms` }}>
              <button class="primary" onClick={props.onBoost}>
                <Symbol size={18}>rocket_launch</Symbol>
                <Trans>Boost a server</Trans>
              </button>
              <button class="done" onClick={props.onClose}>
                <Trans>Let's go</Trans>
              </button>
            </div>
          </div>
        </div>
        <button class="x" onClick={props.onClose} aria-label={t`Close`}>
          <Symbol size={22}>close</Symbol>
        </button>
      </Stage>
    </Portal>
  );
}

function Perk(props: {
  i: number;
  delay: number;
  step: number;
  art: unknown;
  title: unknown;
  text: unknown;
  action?: unknown;
}) {
  const at = () => props.delay + props.i * props.step;
  return (
    <PerkCard style={{ "animation-delay": `${at()}ms` }}>
      <span class="art" style={{ "animation-delay": `${at() + 120}ms` }}>
        {props.art as never}
      </span>
      <div class="text">
        <strong>{props.title as never}</strong>
        <span>{props.text as never}</span>
      </div>
      <Show when={props.action} fallback={<Tick delay={at() + 260} />}>
        {props.action as never}
      </Show>
    </PerkCard>
  );
}

/** A green tick that draws itself in */
function Tick(props: { delay: number }) {
  return (
    <svg class="tick" viewBox="0 0 24 24" width="26" height="26" style={{ "animation-delay": `${props.delay}ms` }}>
      <circle cx="12" cy="12" r="11" fill="color-mix(in srgb, #10b981 18%, transparent)" />
      <path
        d="M7 12.5l3.2 3.2L17 9"
        fill="none"
        stroke="#10b981"
        stroke-width="2.4"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-dasharray="24"
        style={{ "animation-delay": `${props.delay}ms` }}
      />
    </svg>
  );
}

const Stage = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 200,
    color: "var(--md-sys-color-on-surface)",
    "& .backdrop": {
      position: "absolute",
      inset: 0,
      background: "color-mix(in srgb, var(--md-sys-color-surface) 88%, black)",
      backdropFilter: "blur(10px)",
      animation: "gangioFade 0.35s ease-out both",
    },
    "& .confetti": { position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 2 },
    "& .scroll": { position: "absolute", inset: 0, overflowY: "auto", zIndex: 1 },
    "& .inner": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "10px",
      maxWidth: "760px",
      margin: "0 auto",
      padding: "56px 24px 48px",
      textAlign: "center",
    },
    "& .x": {
      position: "absolute",
      top: "20px",
      right: "24px",
      zIndex: 3,
      display: "grid",
      placeItems: "center",
      width: "40px",
      height: "40px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },

    // badge artwork: rotating light, soft glow, rings going out
    "& .hero": { position: "relative", display: "grid", placeItems: "center", width: "220px", height: "220px", marginBottom: "4px" },
    "& .rays": {
      position: "absolute",
      inset: "-40px",
      borderRadius: "50%",
      background:
        "repeating-conic-gradient(from 0deg, color-mix(in srgb, #ff2fb3 22%, transparent) 0deg 8deg, transparent 8deg 22deg)",
      maskImage: "radial-gradient(circle, black 20%, transparent 68%)",
      animation: "gangioFade 1s ease-out 0.3s both, gangioRays 28s linear infinite",
    },
    "& .glow": {
      position: "absolute",
      width: "170px",
      height: "170px",
      borderRadius: "50%",
      background: "radial-gradient(circle, color-mix(in srgb, #c026d3 55%, transparent), transparent 70%)",
      filter: "blur(10px)",
      animation: "gangioFade 0.8s ease-out 0.2s both",
    },
    "& .ring": {
      position: "absolute",
      width: "120px",
      height: "120px",
      borderRadius: "50%",
      border: "2px solid color-mix(in srgb, #f472b6 70%, transparent)",
      opacity: 0,
      animation: "gangioRing 1.6s cubic-bezier(0.2, 0.7, 0.3, 1) 0.25s both",
    },
    "& .badge": {
      position: "relative",
      width: "132px",
      height: "132px",
      borderRadius: "34px",
      filter: "drop-shadow(0 12px 30px rgba(192, 38, 211, 0.45))",
      animation:
        "gangioBadgePop 0.9s cubic-bezier(0.2, 0.9, 0.3, 1.2) 0.1s both, gangioFloat 4s ease-in-out 1.2s infinite",
    },

    "& .eyebrow, & h1, & .lead, & .you, & .soon, & .plan, & .actions": {
      animation: "gangioRise 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) both",
    },
    "& .eyebrow": {
      padding: "4px 12px",
      borderRadius: "999px",
      fontSize: "12px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "#10b981",
      background: "color-mix(in srgb, #10b981 14%, transparent)",
    },
    "& h1": { margin: "4px 0 0", fontSize: "34px", fontWeight: 900, lineHeight: 1.15, letterSpacing: "-0.02em" },
    "& .lead": { margin: 0, maxWidth: "520px", fontSize: "15.5px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },

    "& .you": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      margin: "10px 0 6px",
      padding: "10px 18px 10px 10px",
      borderRadius: "16px",
      textAlign: "left",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    },
    "& .who": { display: "flex", flexDirection: "column", gap: "2px" },
    "& .who .name": { display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "15px", fontWeight: 800 },
    "& .who .sub": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },

    "& .perks": {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
      gap: "10px",
      width: "100%",
      marginTop: "8px",
    },

    "& .soon": { display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", marginTop: "12px" },
    "& .soonTitle": {
      fontSize: "12px",
      fontWeight: 800,
      letterSpacing: "0.05em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-outline)",
    },
    "& .chips": { display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "8px" },
    "& .chips span": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "6px 12px",
      borderRadius: "999px",
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container)",
    },

    "& .plan": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      marginTop: "6px",
      fontSize: "13.5px",
      color: "var(--md-sys-color-on-surface-variant)",
    },

    "& .actions": { display: "flex", gap: "10px", marginTop: "14px" },
    "& .actions button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "48px",
      padding: "0 22px",
      border: "none",
      borderRadius: "14px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "15px",
      fontWeight: 800,
      transition: "transform 0.12s, filter 0.12s",
      _hover: { filter: "brightness(1.08)", transform: "translateY(-1px)" },
      _active: { transform: "scale(0.97)" },
    },
    "& .primary": { color: "var(--md-sys-color-on-primary)", background: "var(--md-sys-color-primary)" },
    "& .done": { color: "#fff", background: "#10b981" },

    "@media (prefers-reduced-motion: reduce)": {
      "& *": { animationDuration: "0.01ms !important", animationIterationCount: "1 !important" },
    },
  },
});

const PerkCard = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    padding: "14px 16px",
    borderRadius: "16px",
    textAlign: "left",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    animation: "gangioRise 0.55s cubic-bezier(0.2, 0.8, 0.2, 1) both",
    transition: "transform 0.15s, box-shadow 0.15s",
    _hover: {
      transform: "translateY(-2px)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-primary) 45%, transparent)",
    },
    "& .art": {
      flexShrink: 0,
      display: "grid",
      placeItems: "center",
      width: "48px",
      height: "48px",
      borderRadius: "14px",
      color: "var(--md-sys-color-primary)",
      background: "var(--md-sys-color-surface-container-high)",
      animation: "gangioBadgePop 0.6s cubic-bezier(0.2, 0.9, 0.3, 1.3) both",
    },
    "& .art img": { width: "32px", height: "32px", objectFit: "contain" },
    "& .text": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "3px" },
    "& .text strong": { fontSize: "14.5px", fontWeight: 800 },
    "& .text span": { fontSize: "12.5px", lineHeight: 1.4, color: "var(--md-sys-color-on-surface-variant)" },
    "& .tick": { flexShrink: 0, animation: "gangioBadgePop 0.4s ease-out both" },
    "& .tick path": { strokeDashoffset: 24, animation: "gangioTick 0.4s ease-out forwards" },
    "& .mini": {
      flexShrink: 0,
      height: "32px",
      padding: "0 12px",
      border: "none",
      borderRadius: "9px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "12.5px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      _hover: { color: "var(--md-sys-color-on-primary)", background: "var(--md-sys-color-primary)" },
    },
  },
});
