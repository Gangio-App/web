import { Show, createEffect, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { markGenesis } from "@revolt/app/interface/GenesisIcon";
import { useClient } from "@revolt/client";
import {
  GENESIS_GIFT_MESSAGE,
  activeGenesisGift as activeGift,
  claimGenesisGift,
  pendingGenesisGifts,
  setActiveGenesisGift as setActiveGift,
} from "@revolt/common/lib/gangio";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

const GENESIS_BADGE = "/assets/badges/genesis-tier-1.svg";
const CONFETTI = ["#ff2fb3", "#a855f7", "#7c3aed", "#10b981", "#ffffff", "#f472b6"];

const [dismissedIds, setDismissedIds] = createSignal<string[]>([]);

export function GiftConfetti() {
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
        const v = speed * (0.55 + Math.random() * 0.6);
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
          round: Math.random() < 0.25,
        });
      }
    };

    const W = () => innerWidth;
    const H = () => innerHeight;
    burst(0, H(), -Math.PI / 3.2, 0.7, 19, 95);
    burst(W(), H(), -Math.PI + Math.PI / 3.2, 0.7, 19, 95);
    const t1 = setTimeout(() => {
      for (let i = 0; i < 60; i++) burst(Math.random() * W(), -20, Math.PI / 2, 0.4, 3, 1);
    }, 650);
    onCleanup(() => clearTimeout(t1));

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
 * Global host that checks for pending Genesis gifts (only after login) and
 * displays a Gangio-styled activation popup when a gift arrives.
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
    const meId = client()?.user?.id;
    if (!tk || !meId || activeGift()) return;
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
    const cl = client();
    const meId = cl?.user?.id;
    if (!tk || !meId) return;
    const t0 = setTimeout(() => void checkPending(), 800);
    const iv = setInterval(() => void checkPending(), 30000);
    const onMsg = (msg: { content?: string; authorId?: string }) => {
      if (msg.authorId !== meId && msg.content && GENESIS_GIFT_MESSAGE.test(msg.content)) {
        void checkPending();
      }
    };
    cl.on("message", onMsg as never);
    onCleanup(() => {
      clearTimeout(t0);
      clearInterval(iv);
      cl.off("message", onMsg as never);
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
          return t`${name} gifted you Genesis`;
        };
        return (
          <Portal>
            <Overlay onClick={(e) => e.target === e.currentTarget && close()}>
              <GiftConfetti />
              <Card role="dialog" aria-modal="true" aria-label={headline()}>
                <button type="button" class="close" aria-label={t`Close`} onClick={close}>
                  <Symbol size={18}>close</Symbol>
                </button>

                <div class="emblem">
                  <img src={GENESIS_BADGE} alt="" />
                </div>

                <div class="from-pill">
                  <Avatar size={20} src={senderUser()?.animatedAvatarURL} fallback={g().from_name} />
                  <span>
                    <Show when={activated()} fallback={<Trans>Gift from {g().from_name}</Trans>}>
                      <Trans>Activated · {dur()}</Trans>
                    </Show>
                  </span>
                </div>

                <h2>
                  <Show when={activated()} fallback={headline()}>
                    <Trans>Welcome to Genesis</Trans>
                  </Show>
                </h2>

                <p class="sub">
                  <Show
                    when={activated()}
                    fallback={
                      <Trans>
                        Activate your {dur()} membership to unlock your growing mark, 2 server boosts, and monthly Gang Coins.
                      </Trans>
                    }
                  >
                    <Trans>Your Genesis Membership is now active across every server.</Trans>
                  </Show>
                </p>

                <div class="perks">
                  <div class="perk">
                    <Symbol size={18} fill>schedule</Symbol>
                    <span>{dur()}</span>
                  </div>
                  <div class="perk">
                    <Symbol size={18} fill>rocket_launch</Symbol>
                    <span><Trans>2 boosts</Trans></span>
                  </div>
                  <div class="perk">
                    <Symbol size={18} fill>toll</Symbol>
                    <span><Trans>1,000 coins/mo</Trans></span>
                  </div>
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
                          <Trans>Go to Genesis</Trans>
                        </button>
                      </>
                    }
                  >
                    <button type="button" class="ghost" onClick={close}>
                      <Trans>Later</Trans>
                    </button>
                    <button type="button" class="cta" disabled={busy()} onClick={activate}>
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
    background: "rgba(0, 0, 0, 0.72)",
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
    maxWidth: "430px",
    padding: "32px 26px 24px",
    borderRadius: "22px",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    color: "var(--md-sys-color-on-surface)",
    background:
      "radial-gradient(120% 70% at 50% 0%, color-mix(in srgb, var(--md-sys-color-primary) 18%, transparent), transparent 65%), var(--md-sys-color-surface-container)",
    boxShadow: "0 28px 70px -18px rgba(0, 0, 0, 0.8), inset 0 1px 0 rgba(255, 255, 255, 0.08)",
    animation: "gangioMenuRise 0.26s cubic-bezier(.23, 1, .32, 1)",
    "& button": { font: "inherit", cursor: "pointer" },
    "& .close": {
      position: "absolute",
      top: "14px",
      right: "14px",
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      border: "none",
      borderRadius: "50%",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "background 0.14s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)", color: "var(--md-sys-color-on-surface)" },
    },
    "& .emblem": {
      width: "68px",
      height: "68px",
      display: "grid",
      placeItems: "center",
      marginBottom: "14px",
      borderRadius: "18px",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 1px 0 rgba(255,255,255,0.08), 0 12px 30px -10px rgba(0,0,0,0.5)",
      "& img": { width: "48px", height: "48px" },
    },
    "& .from-pill": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      padding: "4px 12px 4px 6px",
      borderRadius: "999px",
      fontSize: "12.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.06)",
      marginBottom: "12px",
    },
    "& h2": {
      margin: "0 0 8px",
      fontSize: "24px",
      fontWeight: 900,
      letterSpacing: "-0.02em",
      lineHeight: 1.15,
    },
    "& .sub": {
      margin: "0 0 18px",
      maxWidth: "350px",
      fontSize: "13.5px",
      lineHeight: 1.5,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .perks": {
      display: "grid",
      gridTemplateColumns: "repeat(3, 1fr)",
      gap: "8px",
      width: "100%",
      marginBottom: "22px",
    },
    "& .perk": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "5px",
      padding: "11px 8px",
      borderRadius: "14px",
      fontSize: "12px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 1px 0 rgba(255,255,255,0.05)",
      "& span": { lineHeight: 1.2 },
    },
    "& .err": { margin: "0 0 12px", fontSize: "13px", color: "var(--md-sys-color-error)" },
    "& .actions": {
      display: "flex",
      gap: "10px",
      width: "100%",
    },
    "& .ghost": {
      height: "42px",
      padding: "0 18px",
      border: "none",
      borderRadius: "12px",
      fontSize: "14px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background 0.14s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)", color: "var(--md-sys-color-on-surface)" },
    },
    "& .cta": {
      flex: 1,
      height: "42px",
      padding: "0 20px",
      border: "none",
      borderRadius: "12px",
      fontSize: "14.5px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      boxShadow: "0 10px 26px -8px color-mix(in srgb, var(--md-sys-color-primary) 70%, transparent)",
      transition: "transform 0.14s, filter 0.14s",
      "&:hover:not(:disabled)": { filter: "brightness(1.08)", transform: "translateY(-1px)" },
      "&:active:not(:disabled)": { transform: "scale(0.98)" },
      "&:disabled": { opacity: 0.55, cursor: "default" },
    },
  },
});
