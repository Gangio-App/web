import { For, Match, Show, Switch, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useNavigate } from "@revolt/routing";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import {
  GENESIS_TIERS,
  genesisTierIcon,
  openGenesis,
  setOpenGenesis,
  useGenesisTier,
  useGenesisTierName,
} from "./GenesisIcon";

const HEADER = "/assets/web/genesis_page/genesis_page_header_bg.webp";

/**
 * Mounted once at the app root: the card that opens when you click someone's Genesis mark
 */
export function GenesisCardHost() {
  return (
    <Show when={openGenesis()} keyed>
      {(card) => <GenesisCard userId={card.userId} rect={card.rect} />}
    </Show>
  );
}

function GenesisCard(props: { userId: string; rect: DOMRect }) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const tierOf = useGenesisTier();
  const tierName = useGenesisTierName();

  const close = () => setOpenGenesis(undefined);
  const me = () => client().user;
  const self = () => me()?.id === props.userId;
  const tier = () => tierOf(props.userId) || 1;
  const myTier = () => tierOf(me()?.id);
  const colour = () => GENESIS_TIERS[tier() - 1].colour;
  const name = () => {
    const u = client().users.get(props.userId);
    return u?.displayName ?? u?.username ?? "";
  };

  const months = (m: number) => {
    switch (m) {
      case 0:
        return t`From day one`;
      case 12:
        return t`12+ months`;
      default:
        return t`${m}+ months`;
    }
  };

  const WIDTH = 340;
  const pos = () => {
    const r = props.rect;
    let left = r.right + 10;
    if (left + WIDTH > window.innerWidth - 12) left = Math.max(12, r.left - WIDTH - 10);
    const top = Math.max(12, Math.min(r.top - 60, window.innerHeight - 520));
    return { left: `${left}px`, top: `${top}px` };
  };

  let cardEl: HTMLDivElement | undefined;
  onMount(() => {
    // capture phase: popups and menus stop clicks from bubbling, so listen before they do
    const away = (e: Event) => {
      const target = e.target as Element | null;
      if (cardEl?.contains(target)) return;
      // clicking the same mark again is handled by the mark itself (toggle)
      if (target?.closest?.(".gangio-genesis-button")) return;
      close();
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", esc, true);
    window.addEventListener("resize", close);
    onCleanup(() => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", esc, true);
      window.removeEventListener("resize", close);
    });
  });

  function go(path: string) {
    close();
    navigate(path);
  }

  return (
    <Portal>
      <Card
        ref={cardEl}
        role="dialog"
        aria-label={t`Genesis`}
        style={{ ...pos(), "--tc": colour() }}
        on:mousedown={(e) => e.stopPropagation()}
      >
        <div class="head" style={{ "background-image": `url('${HEADER}')` }}>
          <i class="shine" />
          <span class="eyebrow">
            <Trans>Genesis membership</Trans>
          </span>
          <img class="mark" src={genesisTierIcon(tier())} alt="" draggable={false} />
          <button class="x" aria-label={t`Close`} onClick={close}>
            <Symbol size={18}>close</Symbol>
          </button>
        </div>

        <div class="body">
          <div class="title">
            <strong>
              <Show when={!self()} fallback={<Trans>Your Genesis</Trans>}>
                <Trans>{name()} has Genesis</Trans>
              </Show>
            </strong>
            <span class="chip">
              {tierName(tier())} · {months(GENESIS_TIERS[tier() - 1].months)}
            </span>
          </div>
          <p class="sub">
            <Trans>
              Genesis members wear this mark next to their name. It changes colour the longer they stay
              without a break.
            </Trans>
          </p>

          {/* the five tiers, filled up to theirs */}
          <div class="ladder" style={{ "--fill": `${((tier() - 1) / 4) * 100}%` }}>
            <i class="track">
              <i />
            </i>
            <For each={GENESIS_TIERS}>
              {(g, i) => (
                <span
                  class="step"
                  data-on={g.tier <= tier() ? "" : undefined}
                  data-now={g.tier === tier() ? "" : undefined}
                  style={{ "--c": g.colour, "animation-delay": `${120 + i() * 60}ms` }}
                  use:floating={{
                    tooltip: { placement: "top", content: `${tierName(g.tier)} · ${months(g.months)}` },
                  }}
                >
                  <img src={genesisTierIcon(g.tier)} alt="" draggable={false} />
                </span>
              )}
            </For>
          </div>

          <ul class="perks">
            <li>
              <Symbol size={18}>verified</Symbol>
              <Trans>A mark that grows with you</Trans>
            </li>
            <li>
              <Symbol size={18}>rocket_launch</Symbol>
              <Trans>Server boosts included</Trans>
            </li>
            <li>
              <Symbol size={18}>toll</Symbol>
              <Trans>Coins every month</Trans>
            </li>
            <li>
              <Symbol size={18}>sell</Symbol>
              <Trans>10% off the Gang Shop</Trans>
            </li>
          </ul>

          <div class="acts">
            <Switch>
              <Match when={self()}>
                <button class="main" onClick={() => go("/genesis")}>
                  <Symbol size={18}>diamond</Symbol>
                  <Trans>Manage Genesis</Trans>
                </button>
              </Match>
              <Match when={myTier()}>
                <span class="have">
                  <Symbol size={18} fill>
                    check_circle
                  </Symbol>
                  <Trans>You're a Genesis member too</Trans>
                </span>
              </Match>
              <Match when={!myTier()}>
                <button class="main" onClick={() => go("/genesis?plan=genesis_3m")}>
                  <Symbol size={18}>diamond</Symbol>
                  <Trans>Get Genesis</Trans>
                </button>
              </Match>
            </Switch>
            <button
              class="gift"
              aria-label={t`Gift Genesis`}
              use:floating={{ tooltip: { placement: "top", content: t`Gift Genesis to a friend` } }}
              onClick={() => go("/genesis?gift=1")}
            >
              <Symbol size={20}>redeem</Symbol>
            </button>
          </div>
          <button class="more" onClick={() => go("/genesis")}>
            <Trans>See everything Genesis gives you</Trans>
            <Symbol size={16}>arrow_forward</Symbol>
          </button>
        </div>
      </Card>
    </Portal>
  );
}

const Card = styled("div", {
  base: {
    "--tc": "#7C5CFF",
    position: "fixed",
    zIndex: 1000,
    width: "340px",
    overflow: "hidden",
    borderRadius: "20px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 22px 56px -14px rgba(0,0,0,0.55), inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    transformOrigin: "left center",
    animation: "gangioTipPop 0.32s cubic-bezier(.2,.9,.3,1.15) both",

    // header: the Genesis silk, the mark floating on it
    "& .head": {
      position: "relative",
      height: "120px",
      overflow: "hidden",
      backgroundSize: "cover",
      backgroundPosition: "center 30%",
    },
    "& .head::after": {
      content: '""',
      position: "absolute",
      inset: 0,
      background: "linear-gradient(180deg, transparent 40%, var(--md-sys-color-surface-container))",
    },
    "& .shine": {
      position: "absolute",
      top: 0,
      bottom: 0,
      left: "-60%",
      width: "45%",
      zIndex: 1,
      background: "linear-gradient(100deg, transparent, rgba(255,255,255,0.28), transparent)",
      transform: "skewX(-20deg)",
      animation: "gangioSweep 1.4s 0.25s cubic-bezier(.4,0,.2,1) both",
    },
    "& .eyebrow": {
      position: "absolute",
      top: "14px",
      left: "16px",
      zIndex: 2,
      padding: "4px 10px",
      borderRadius: "999px",
      fontSize: "10.5px",
      fontWeight: 900,
      letterSpacing: "0.08em",
      textTransform: "uppercase",
      color: "#fff",
      background: "rgba(10, 6, 24, 0.45)",
      backdropFilter: "blur(8px)",
      boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.14)",
    },
    "& .mark": {
      position: "absolute",
      left: "16px",
      bottom: "-2px",
      zIndex: 2,
      width: "72px",
      height: "72px",
      filter: "drop-shadow(0 10px 18px rgba(0,0,0,0.45))",
      animation: "gangioBadgePop 0.6s 0.1s cubic-bezier(.2,.9,.3,1.3) both, gangioFloat 3.4s 0.8s ease-in-out infinite",
    },
    "& .x": {
      position: "absolute",
      top: "10px",
      right: "10px",
      zIndex: 2,
      display: "grid",
      placeItems: "center",
      width: "30px",
      height: "30px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "#fff",
      background: "rgba(10, 6, 24, 0.4)",
      backdropFilter: "blur(8px)",
      transition: "transform 0.25s cubic-bezier(.34,1.56,.64,1), background 0.15s",
      _hover: { transform: "rotate(90deg)", background: "rgba(10, 6, 24, 0.6)" },
    },

    "& .body": {
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      padding: "10px 16px 14px",
      "& > *": { animation: "gangioRise 0.4s cubic-bezier(.2,.8,.2,1) backwards" },
      "& > :nth-child(2)": { animationDelay: "50ms" },
      "& > :nth-child(3)": { animationDelay: "100ms" },
      "& > :nth-child(4)": { animationDelay: "150ms" },
      "& > :nth-child(n+5)": { animationDelay: "200ms" },
    },
    "& .title": { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "6px" },
    "& .title strong": { fontSize: "18px", fontWeight: 900, lineHeight: 1.2, wordBreak: "break-word" },
    "& .chip": {
      padding: "3px 10px",
      borderRadius: "999px",
      fontSize: "12px",
      fontWeight: 800,
      color: "var(--tc)",
      background: "color-mix(in srgb, var(--tc) 16%, transparent)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--tc) 35%, transparent)",
    },
    "& .sub": { margin: 0, fontSize: "13px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },

    // the ladder: five marks on a track filled up to the holder's tier
    "& .ladder": {
      position: "relative",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      padding: "10px 12px",
      borderRadius: "14px",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .track": {
      position: "absolute",
      left: "30px",
      right: "30px",
      top: "50%",
      height: "3px",
      marginTop: "-1.5px",
      borderRadius: "999px",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .track i": {
      display: "block",
      width: "var(--fill)",
      height: "100%",
      borderRadius: "inherit",
      background: "var(--tc)",
      transformOrigin: "left",
      animation: "gangioFill 0.9s 0.3s cubic-bezier(.2,.8,.2,1) backwards",
    },
    "& .step": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      width: "34px",
      height: "34px",
      borderRadius: "11px",
      background: "var(--md-sys-color-surface-container-highest)",
      animation: "gangioRise 0.4s cubic-bezier(.2,.8,.2,1) backwards",
      transition: "transform 0.2s cubic-bezier(.34,1.56,.64,1)",
      _hover: { transform: "translateY(-3px) scale(1.08)" },
    },
    "& .step img": { width: "24px", height: "24px", filter: "grayscale(1) opacity(0.4)", transition: "filter 0.2s" },
    "& .step[data-on] img": { filter: "none" },
    "& .step[data-now]": {
      background: "color-mix(in srgb, var(--c) 22%, var(--md-sys-color-surface-container-highest))",
      boxShadow: "inset 0 0 0 2px var(--c)",
    },

    "& .perks": {
      display: "grid",
      gridTemplateColumns: "1fr 1fr",
      gap: "6px",
      margin: 0,
      padding: 0,
      listStyle: "none",
    },
    "& .perks li": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "8px 10px",
      borderRadius: "11px",
      fontSize: "12px",
      fontWeight: 700,
      lineHeight: 1.25,
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background 0.15s, transform 0.2s cubic-bezier(.34,1.56,.64,1)",
      _hover: { transform: "translateY(-1px)", background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .perks li > :first-child": { flexShrink: 0, color: "var(--tc)" },

    "& .acts": { display: "flex", gap: "8px", marginTop: "2px" },
    "& .main, & .gift": {
      position: "relative",
      overflow: "hidden",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "8px",
      height: "42px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 900,
      transition: "transform 0.15s cubic-bezier(.34,1.56,.64,1), filter 0.15s, background 0.15s",
      "&:active": { transform: "scale(0.96)" },
    },
    "& .main": {
      flex: 1,
      color: "#fff",
      background: "#7C5CFF",
      boxShadow: "0 10px 22px -12px rgba(124, 92, 255, 0.95)",
      "&::after": {
        content: '""',
        position: "absolute",
        top: 0,
        bottom: 0,
        left: "-60%",
        width: "45%",
        background: "linear-gradient(100deg, transparent, rgba(255,255,255,0.35), transparent)",
        transform: "skewX(-20deg)",
        opacity: 0,
      },
      _hover: { filter: "brightness(1.08)", transform: "translateY(-1px)" },
      "&:hover::after": { animation: "gangioSweep 0.9s cubic-bezier(.4,0,.2,1)" },
    },
    "& .gift": {
      width: "42px",
      flexShrink: 0,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      _hover: { transform: "translateY(-1px) rotate(-8deg)", background: "color-mix(in srgb, #7C5CFF 22%, var(--md-sys-color-surface-container-highest))" },
    },
    "& .have": {
      flex: 1,
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "8px",
      height: "42px",
      borderRadius: "12px",
      fontSize: "13.5px",
      fontWeight: 800,
      color: "#10b981",
      background: "rgba(16, 185, 129, 0.12)",
      boxShadow: "inset 0 0 0 1px rgba(16, 185, 129, 0.35)",
    },
    "& .more": {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "4px",
      padding: "4px",
      border: "none",
      cursor: "pointer",
      font: "inherit",
      fontSize: "12.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "none",
      transition: "color 0.15s",
      "& > :last-child": { transition: "transform 0.2s cubic-bezier(.34,1.56,.64,1)" },
      _hover: { color: "var(--md-sys-color-on-surface)" },
      "&:hover > :last-child": { transform: "translateX(3px)" },
    },
    "@media (prefers-reduced-motion: reduce)": { "&, & *": { animation: "none !important" } },
  },
});
