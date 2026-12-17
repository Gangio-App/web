import { Show, createEffect, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { markGenesis } from "@revolt/app/interface/GenesisIcon";
import { useClient } from "@revolt/client";
import {
  claimGenesisGift,
  pendingGenesisGifts,
  type GenesisGiftPending,
} from "@revolt/common/lib/gangio";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

const GENESIS_BADGE = "/assets/badges/genesis-tier-1.svg";
const CONFETTI = ["#ff2fb3", "#a855f7", "#7c3aed", "#10b981", "#ffffff", "#f472b6", "#fbbf24"];

const [activeGift, setActiveGift] = createSignal<GenesisGiftPending>();
const [dismissedIds, setDismissedIds] = createSignal<string[]>([]);

export function triggerGenesisGiftPopup(gift: GenesisGiftPending) {
  setActiveGift(gift);
}

function GiftConfetti() {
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
    const burst = (x: number, y: number, angle: number, spread: number, speed: number, n: number) => {
      for (let i = 0; i < n; i++) {
        const dir = angle + (Math.random() - 0.5) * spread;
        const v = speed * (0.55 + Math.random() * 0.65);
        parts.push({
          x,
          y,
          vx: Math.cos(dir) * v,
          vy: Math.sin(dir) * v,
          a: Math.random() * Math.PI,
          va: (Math.random() - 0.5) * 0.28,
          w: 6 + Math.random() * 6,
          h: 8 + Math.random() * 8,
          c: CONFETTI[(Math.random() * CONFETTI.length) | 0],
          life: 1,
          round: Math.random() < 0.3,
        });
      }
    };

    const W = () => innerWidth;
    const H = () => innerHeight;
    burst(0, H(), -Math.PI / 3.2, 0.7, 19, 100);
    burst(W(), H(), -Math.PI + Math.PI / 3.2, 0.7, 19, 100);
    const t1 = setTimeout(() => {
      for (let i = 0; i < 65; i++) burst(Math.random() * W(), -20, Math.PI / 2, 0.4, 3.5, 1);
    }, 650);
    onCleanup(() => clearTimeout(t1));

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(2, (now - last) / 16.67);
      last = now;
      ctx.clearRect(0, 0, W(), H());
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.vy += 0.3 * dt;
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
        ctx.scale(Math.cos(p.a * 2), 1);
        ctx.fillStyle = p.c;
        if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.w / 2.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }
      if (parts.length) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  });
  onCleanup(() => cancelAnimationFrame(frame));

  return <canvas ref={canvas} class="confetti" />;
}

/**
 * Global host that checks for pending Genesis gifts and displays a
 * celebratory activation popup when the user receives one.
 */
export function GenesisGiftPopupHost() {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const navigate = useNavigate();
  const token = () => state.auth.getSession()?.token;

  const [busy, setBusy] = createSignal(false);
  const [activated, setActivated] = createSignal(false);
  const [error, setError] = createSignal<string>();

  async function checkPending() {
    const tk = token();
    if (!tk || activeGift()) return;
    try {
      const res = await pendingGenesisGifts(tk);
      const next = res.gifts.find((g) => !dismissedIds().includes(g.id));
      if (next) {
        setActivated(false);
        setError(undefined);
        setActiveGift(next);
      }
    } catch {
      // ignore
    }
  }

  createEffect(() => {
    const tk = token();
    if (!tk) return;
    const t0 = setTimeout(() => void checkPending(), 1500);
    const iv = setInterval(() => void checkPending(), 30000);
    onCleanup(() => {
      clearTimeout(t0);
      clearInterval(iv);
    });
  });

  async function activate() {
    const g = activeGift();
    if (!g || busy()) return;
    setBusy(true);
    setError(undefined);
    try {
      await claimGenesisGift(token(), g.id);
      const meId = client().user?.id;
      if (meId) markGenesis(meId);
      setActivated(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function close() {
    const g = activeGift();
    if (g) setDismissedIds((ids) => [...ids, g.id]);
    setActiveGift(undefined);
    setActivated(false);
  }

  const senderUser = () => {
    const id = activeGift()?.from;
    return id ? client().users.get(id) : undefined;
  };

  return (
    <Show when={activeGift()}>
      {(g) => {
        const dur = () => (g().days >= 365 ? t`1 Year` : t`1 Month`);
        const headline = () => {
          const name = g().from_name;
          return t`${name} gifted you a Genesis Membership!`;
        };
        return (
          <Portal>
            <Overlay onClick={(e) => e.target === e.currentTarget && close()}>
              <GiftConfetti />
              <Card role="dialog" aria-modal="true" aria-label={headline()}>
                <div class="aura" />
                <button type="button" class="close" aria-label={t`Close`} onClick={close}>
                  <Symbol size={18}>close</Symbol>
                </button>

                <div class="crest">
                  <div class="ring" />
                  <img class="badge" src={GENESIS_BADGE} alt="" />
                  <div class="sender-av">
                    <Avatar size={36} src={senderUser()?.animatedAvatarURL} fallback={g().from_name} />
                  </div>
                </div>

                <span class="kicker">
                  <Symbol size={14} fill>redeem</Symbol>
                  <Show when={activated()} fallback={<Trans>Incoming Genesis Gift</Trans>}>
                    <Trans>Genesis Activated</Trans>
                  </Show>
                </span>

                <h2>
                  <Show when={activated()} fallback={headline()}>
                    <Trans>Welcome to Genesis!</Trans>
                  </Show>
                </h2>

                <p class="sub">
                  <Show
                    when={activated()}
                    fallback={
                      <Trans>
                        Activate your gift to unlock your Genesis badge, 2 server boosts, monthly Gang Coins, and custom profile perks.
                      </Trans>
                    }
                  >
                    <Trans>Your Genesis Membership is now active. Enjoy your perks across every server!</Trans>
                  </Show>
                </p>

                <div class="perks">
                  <span>
                    <Symbol size={16} fill>schedule</Symbol>
                    {dur()}
                  </span>
                  <span>
                    <Symbol size={16} fill>rocket_launch</Symbol>
                    <Trans>2 Server Boosts</Trans>
                  </span>
                  <span>
                    <Symbol size={16} fill>toll</Symbol>
                    <Trans>1,000 Coins/mo</Trans>
                  </span>
                </div>

                <Show when={error()}>
                  <p class="err">{error()}</p>
                </Show>

                <div class="actions">
                  <Show
                    when={!activated()}
                    fallback={
                      <>
                        <button type="button" class="ghost" onClick={close}>
                          <Trans>Done</Trans>
                        </button>
                        <button
                          type="button"
                          class="cta"
                          onClick={() => {
                            close();
                            navigate("/genesis");
                          }}
                        >
                          <Trans>Explore Genesis</Trans>
                        </button>
                      </>
                    }
                  >
                    <button type="button" class="ghost" onClick={close}>
                      <Trans>Later</Trans>
                    </button>
                    <button type="button" class="cta" disabled={busy()} onClick={activate}>
                      <Symbol size={18} fill>auto_awesome</Symbol>
                      <Show when={!busy()} fallback={<Trans>Activating…</Trans>}>
                        <Trans>Activate Genesis</Trans>
                      </Show>
                    </button>
                  </Show>
                </div>
              </Card>
            </Overlay>
          </Portal>
        );
      }}
    </Show>
  );
}

const Overlay = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 140,
    display: "grid",
    placeItems: "center",
    padding: "20px",
    background: "rgba(6, 5, 14, 0.78)",
    backdropFilter: "blur(8px)",
    animation: "gangioFade 0.2s ease-out",
    "& .confetti": {
      position: "fixed",
      inset: 0,
      width: "100%",
      height: "100%",
      pointerEvents: "none",
    },
  },
});

const Card = styled("div", {
  base: {
    position: "relative",
    width: "100%",
    maxWidth: "460px",
    padding: "34px 28px 26px",
    borderRadius: "24px",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    color: "#fff",
    background: "linear-gradient(165deg, #1b1530 0%, #110e1d 60%, #161126 100%)",
    boxShadow: "0 32px 90px -12px rgba(124, 92, 255, 0.5), inset 0 0 0 1px rgba(255, 255, 255, 0.14)",
    animation: "gangioMenuRise 0.34s cubic-bezier(.2, 1.15, .3, 1)",
    "& button": { font: "inherit", cursor: "pointer" },
    "& .aura": {
      position: "absolute",
      top: "-90px",
      left: "50%",
      transform: "translateX(-50%)",
      width: "380px",
      height: "240px",
      background: "radial-gradient(circle, rgba(168, 85, 247, 0.48) 0%, rgba(236, 72, 153, 0.22) 45%, transparent 72%)",
      pointerEvents: "none",
    },
    "& .close": {
      position: "absolute",
      top: "14px",
      right: "14px",
      zIndex: 2,
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      border: "none",
      borderRadius: "50%",
      color: "rgba(255,255,255,0.7)",
      background: "rgba(255,255,255,0.08)",
      _hover: { color: "#fff", background: "rgba(255,255,255,0.16)" },
    },
    "& .crest": {
      position: "relative",
      width: "92px",
      height: "92px",
      display: "grid",
      placeItems: "center",
      marginBottom: "14px",
    },
    "& .ring": {
      position: "absolute",
      inset: 0,
      borderRadius: "50%",
      background: "conic-gradient(from 0deg, #7c5cff, #ec4899, #fbbf24, #7c5cff)",
      padding: "2px",
      opacity: 0.75,
      animation: "gangioSpin 8s linear infinite",
      mask: "radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))",
    },
    "& .badge": {
      width: "66px",
      height: "66px",
      filter: "drop-shadow(0 8px 24px rgba(168, 85, 247, 0.65))",
    },
    "& .sender-av": {
      position: "absolute",
      bottom: "-2px",
      right: "-2px",
      borderRadius: "50%",
      padding: "2px",
      background: "#151126",
      boxShadow: "0 4px 14px rgba(0,0,0,0.6)",
    },
    "& .kicker": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "4px 12px",
      borderRadius: "999px",
      fontSize: "11.5px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "#e9d5ff",
      background: "rgba(168, 85, 247, 0.22)",
      border: "1px solid rgba(192, 132, 252, 0.35)",
      marginBottom: "10px",
    },
    "& h2": {
      margin: "0 0 8px",
      fontSize: "23px",
      fontWeight: 900,
      lineHeight: 1.2,
    },
    "& .sub": {
      margin: "0 0 18px",
      maxWidth: "360px",
      fontSize: "13.5px",
      lineHeight: 1.5,
      color: "rgba(255, 255, 255, 0.78)",
    },
    "& .perks": {
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: "8px",
      marginBottom: "22px",
      "& span": {
        display: "inline-flex",
        alignItems: "center",
        gap: "5px",
        padding: "6px 11px",
        borderRadius: "10px",
        fontSize: "12.5px",
        fontWeight: 700,
        color: "#f3e8ff",
        background: "rgba(255, 255, 255, 0.08)",
        border: "1px solid rgba(255, 255, 255, 0.09)",
      },
    },
    "& .err": { margin: "0 0 12px", fontSize: "13px", color: "#fda4af" },
    "& .actions": {
      display: "flex",
      gap: "10px",
      width: "100%",
      justifyContent: "center",
    },
    "& .ghost": {
      height: "44px",
      padding: "0 18px",
      border: "1px solid rgba(255,255,255,0.16)",
      borderRadius: "12px",
      fontWeight: 700,
      color: "rgba(255,255,255,0.85)",
      background: "rgba(255,255,255,0.05)",
      _hover: { background: "rgba(255,255,255,0.11)" },
    },
    "& .cta": {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "8px",
      flex: 1,
      maxWidth: "220px",
      height: "44px",
      padding: "0 20px",
      border: "none",
      borderRadius: "12px",
      fontSize: "14.5px",
      fontWeight: 800,
      color: "#fff",
      background: "linear-gradient(135deg, #7c5cff 0%, #c026d3 100%)",
      boxShadow: "0 10px 28px -6px rgba(168, 85, 247, 0.7)",
      transition: "transform 0.14s, filter 0.14s",
      "&:hover:not(:disabled)": { filter: "brightness(1.08)", transform: "translateY(-1px)" },
      "&:disabled": { opacity: 0.6, cursor: "default" },
    },
  },
});
