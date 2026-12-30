import { For, JSX, Show, createResource, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { type ProfileEffectInfo, type ProfileFrame, type ShopBundle, type ShopItem, type ShopProfile, profileEffectOf, profileFrameOf } from "@revolt/common/lib/gangio";
import { ProfileEffectOverlay } from "@revolt/app/interface/ProfileEffect";
import { ProfileFrameOverlay } from "@revolt/app/interface/ProfileFrame";
import { GangCoin } from "@revolt/app/interface/GangCoin";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { PlatePreview } from "./ShopNameplates";

/** Items of a bundle, in its order */
export const bundleItems = (p: ShopProfile, b: ShopBundle) =>
  b.items.map((id) => p.items.find((i) => i.id === id)).filter((i): i is ShopItem => !!i);

/** What's still to pay: items you own come off at the bundle's rate, then the Genesis discount */
export function bundlePrice(p: ShopProfile, b: ShopBundle) {
  const items = bundleItems(p, b);
  const missing = items.filter((i) => !p.owned.includes(i.id)).reduce((n, i) => n + i.price, 0);
  const base = Math.round((b.price * missing) / Math.max(1, b.full_price));
  return Math.round(base * (1 - (p.genesis_discount ?? 0)));
}

export const bundleSavings = (b: ShopBundle) =>
  b.full_price > b.price ? Math.round((1 - b.price / b.full_price) * 100) : 0;

const ownsAll = (p: ShopProfile, b: ShopBundle) => b.items.every((id) => p.owned.includes(id));

/**
 * Everything in the bundle worn at once: your avatar in the frame beside your
 * member row with the nameplate
 */
export function BundleStage(props: { p: ShopProfile; bundle: ShopBundle; big?: boolean }) {
  const roomy = window.innerWidth > 1100;
  const client = useClient();
  const items = () => bundleItems(props.p, props.bundle);
  const frame = () => items().find((i) => i.type === "frame")?.image ?? undefined;
  const plate = () => items().find((i) => i.type === "nameplate")?.image ?? undefined;
  const pframe = () => profileFrameOf(items().find((i) => i.type === "profile_frame"));
  const effect = () => profileEffectOf(items().find((i) => i.type === "profile_effect"));
  const extras = () => items().filter((i) => !["frame", "nameplate", "profile_frame", "profile_effect"].includes(i.type));
  if (props.big || pframe() || effect()) {
    return (
      <Stage data-big={props.big ? "" : undefined} data-show="" style={{ "--accent": props.bundle.accent ?? "#7c5cff" }}>
        <ProfileShowcase avatarFrame={frame()} plate={plate()} profileFrame={pframe()} effect={effect()} message scale={roomy || (props.big && window.innerWidth > 640) ? 1 : 0.56} />
      </Stage>
    );
  }
  return (
    <Stage data-big={props.big ? "" : undefined} style={{ "--accent": props.bundle.accent ?? "#7c5cff" }}>
      <Show when={frame()}>
        <div class="avatar">
          <Avatar
            size={props.big ? 132 : 104}
            src={client().user?.animatedAvatarURL}
            fallback={client().user?.displayName}
            frame={frame()}
          />
        </div>
      </Show>
      <div class="side">
        <Show when={plate()}>
          <PlatePreview src={plate()} name={client().user?.displayName ?? "gangio"} />
        </Show>
        <Show when={extras().length}>
          <div class="extras">
            <For each={extras()}>{(i) => <span>{i.name}</span>}</For>
          </div>
        </Show>
      </div>
    </Stage>
  );
}

/**
 * A mock of your profile card wearing the pieces, with a chat message laid
 * over its corner, like the real thing would look
 */
export function ProfileShowcase(props: {
  avatarFrame?: string;
  plate?: string;
  profileFrame?: ProfileFrame;
  /** an effect to play over the card, over and over */
  effect?: ProfileEffectInfo;
  message?: boolean;
  scale?: number;
}) {
  const { t } = useLingui();
  const client = useClient();
  const me = () => client().user;
  const [profile] = createResource(() => me()?.fetchProfile().catch(() => undefined));
  const banner = () => profile()?.animatedBannerURL;
  return (
    <Show_ data-fx-host="" data-effect={props.effect ? "" : undefined} style={{ "--s": String(props.scale ?? 1) }} data-solo={props.message ? undefined : ""} data-pf={props.profileFrame ? "" : undefined}>
      <div class="card">
        <ProfileFrameOverlay frame={props.profileFrame} scale={(props.effect ? 0.39 : 0.8) * (props.scale ?? 1)} />
        <ProfileEffectOverlay effect={props.effect} hover />
        <div class="banner" style={banner() ? { "background-image": `url('${banner()}')` } : undefined} />
        <div class="av" data-fx-anchor="">
          <Avatar size={Math.round((props.effect ? 56 : 84) * (props.scale ?? 1))} src={me()?.animatedAvatarURL} fallback={me()?.displayName} frame={props.avatarFrame} />
        </div>
        <div class="who">
          <strong>{me()?.displayName ?? "gangio"}</strong>
          <span>{me()?.username}</span>
          {/* the message lies over this corner, so with one the nameplate goes on top of it instead */}
          <Show when={props.plate && !props.message}>
            <div class="plate">
              <PlatePreview src={props.plate} name={me()?.displayName ?? "gangio"} />
            </div>
          </Show>
        </div>
      </div>
      <Show when={props.message}>
        <div class="msg" data-plate={props.plate ? "" : undefined}>
          <Show when={props.plate}>
            <div class="row">
              <PlatePreview src={props.plate} name={me()?.displayName ?? "gangio"} />
            </div>
          </Show>
          <Avatar size={Math.round(38 * (props.scale ?? 1))} src={me()?.animatedAvatarURL} fallback={me()?.displayName} frame={props.avatarFrame} />
          <div class="txt">
            <span>
              <b>{me()?.displayName ?? "gangio"}</b>
              <small>{t`Today`}</small>
            </span>
            <p>{t`Look at my new set!`}</p>
          </div>
          <Show when={!props.plate}>
            <div class="fake">
              <Symbol size={18}>add_circle</Symbol>
              <span class="grow" />
              <Symbol size={18}>mood</Symbol>
            </div>
          </Show>
        </div>
      </Show>
    </Show_>
  );
}

const Show_ = styled("div", {
  base: {
    position: "relative",
    width: "calc(560px * var(--s))",
    maxWidth: "100%",
    height: "calc(260px * var(--s))",
    "&[data-solo]": { width: "calc(340px * var(--s))", height: "calc(232px * var(--s))" },
    "&[data-solo][data-pf]": { height: "calc(268px * var(--s))" },
    "&[data-pf] .card": { top: "calc(58px * var(--s))" },
    "&[data-pf]:not([data-solo])": { height: "calc(296px * var(--s))" },
    // Reserve separate space for the entrance and the nameplate sample.
    "&[data-effect]": {
      width: "calc(524px * var(--s))", height: "calc(296px * var(--s))",
      "& .card": {
        top: "auto", bottom: 0, width: "calc(166.5px * var(--s))", height: "auto", aspectRatio: "9 / 16",
      },
      "& .banner": { height: "calc(76px * var(--s))" },
      "& .av": { top: "calc(46px * var(--s))", left: "calc(14px * var(--s))" },
      "& .who": {
        padding: "calc(36px * var(--s)) calc(14px * var(--s)) 0",
        "& strong, & > span": { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
        "& strong": { fontSize: "calc(16px * var(--s))" },
        "& > span": { fontSize: "calc(12px * var(--s))" },
      },
      "& .msg": { bottom: "14%", maxWidth: "calc(100% - 180px * var(--s))", gridTemplateColumns: "auto minmax(0, 1fr)", overflow: "hidden" },
    },
    "&[data-effect][data-pf] .card": { top: "auto", width: "calc(148.5px * var(--s))" },
    "&[data-effect][data-solo] .card": { width: "100%" },
    "&[data-effect][data-solo]": { width: "calc(180px * var(--s))", height: "calc(320px * var(--s))" },
    "& .card": {
      position: "absolute",
      left: 0,
      top: "calc(22px * var(--s))",
      width: "calc(340px * var(--s))",
      height: "calc(210px * var(--s))",
      borderRadius: "calc(20px * var(--s))",
      background: "var(--md-sys-color-surface-container-low)",
      boxShadow: "0 20px 44px -18px rgba(0, 0, 0, 0.7)",
    },
    "& .banner": {
      height: "calc(92px * var(--s))",
      borderRadius: "calc(20px * var(--s)) calc(20px * var(--s)) 0 0",
      backgroundColor: "color-mix(in srgb, var(--accent, #7c5cff) 45%, var(--md-sys-color-surface-container-high))",
      backgroundSize: "cover",
      backgroundPosition: "center",
    },
    "& .av": { position: "absolute", left: "calc(18px * var(--s))", top: "calc(48px * var(--s))" },
    "& .who": {
      display: "flex",
      flexDirection: "column",
      padding: "calc(44px * var(--s)) calc(20px * var(--s)) 0",
      "& strong": { fontSize: "calc(20px * var(--s))", fontWeight: 800, color: "var(--md-sys-color-on-surface)" },
      "& > span": { fontSize: "calc(13.5px * var(--s))", color: "var(--md-sys-color-on-surface-variant)" },
    },
    "& .plate": { position: "absolute", right: "calc(14px * var(--s))", top: "calc(104px * var(--s))", width: "calc(150px * var(--s))", "& > div": { width: "100%", height: "calc(38px * var(--s))" } },
    "& .msg": {
      position: "absolute",
      right: 0,
      bottom: 0,
      display: "grid",
      gridTemplateColumns: "auto 1fr",
      gap: "10px 12px",
      width: "calc(300px * var(--s))",
      padding: "calc(14px * var(--s))",
      borderRadius: "calc(18px * var(--s))",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "0 20px 44px -16px rgba(0, 0, 0, 0.75), inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
      zIndex: 6,
      "&[data-plate]": { width: "calc(330px * var(--s))", padding: "calc(10px * var(--s)) calc(10px * var(--s)) calc(14px * var(--s))" },
      "& .row": { gridColumn: "1 / -1", "& > div": { width: "100%", maxWidth: "none", height: "calc(58px * var(--s))" } },
      "&[data-plate] > :nth-child(2)": { marginLeft: "calc(6px * var(--s))" },
      "& .txt span": { display: "flex", alignItems: "baseline", gap: "8px" },
      "& .txt b": { fontSize: "calc(14.5px * var(--s))", color: "var(--md-sys-color-on-surface)" },
      "& .txt small": { fontSize: "calc(12px * var(--s))", color: "var(--md-sys-color-on-surface-variant)" },
      "& .txt p": { margin: "2px 0 0", fontSize: "calc(14.5px * var(--s))", color: "var(--md-sys-color-on-surface)" },
      "& .fake": {
        gridColumn: "1 / -1",
        display: "flex",
        alignItems: "center",
        height: "calc(38px * var(--s))",
        padding: "0 10px",
        borderRadius: "calc(12px * var(--s))",
        color: "var(--md-sys-color-on-surface-variant)",
        background: "var(--md-sys-color-surface-container-high)",
        "& .grow": { flex: 1 },
      },
    },
  },
});

/** The wide card for a bundle: everything on one stage, its price and saving, Purchase */
export function BundleTile(props: {
  p: ShopProfile;
  bundle: ShopBundle;
  big?: boolean;
  onOpen?: () => void;
  onBuy: () => void;
  onGift?: () => void;
}) {
  const { t } = useLingui();
  const savings = () => bundleSavings(props.bundle);
  const partial = () => !ownsAll(props.p, props.bundle) && props.bundle.items.some((id) => props.p.owned.includes(id));
  const title = () => {
    const count = props.bundle.items.length;
    const name = props.bundle.name;
    return t`${count}-piece ${name}`;
  };
  return (
    <Tile data-card="" data-big={props.big ? "" : undefined} style={{ "--accent": props.bundle.accent ?? "#7c5cff" }}>
      <button class="open" disabled={!props.onOpen} aria-label={props.bundle.name} onClick={() => props.onOpen?.()}>
        <BundleStage p={props.p} bundle={props.bundle} big={props.big} />
      </button>
      <div class="foot">
        <strong>{title()}</strong>
        <div class="price">
          <Show
            when={!ownsAll(props.p, props.bundle)}
            fallback={
              <span class="owned">
                <Symbol size={16}>check_circle</Symbol>
                <Trans>You own the whole set</Trans>
              </span>
            }
          >
            <GangCoin size={16} />
            <b>{bundlePrice(props.p, props.bundle).toLocaleString()}</b>
            <Show when={!partial() && savings()}>
              <s>{props.bundle.full_price.toLocaleString()}</s>
              <em>(-{savings()}%)</em>
            </Show>
          </Show>
        </div>
        <div class="actions">
          <Show when={!ownsAll(props.p, props.bundle)}>
            <Halo>
              <button class="purchase" onClick={props.onBuy}>
                <Show when={props.p.balance >= bundlePrice(props.p, props.bundle)} fallback={<Trans>Buy Gang Coins</Trans>}>
                <Show when={partial()} fallback={<Trans>Purchase</Trans>}>
                  <Trans>Complete the set</Trans>
                </Show>
                </Show>
              </button>
            </Halo>
          </Show>
          <Show when={props.onGift && ownsAll(props.p, props.bundle)}>
            <button class="giftwide" onClick={() => props.onGift?.()}>
              <Symbol size={18}>redeem</Symbol>
              <Trans>Gift this set</Trans>
            </button>
          </Show>
          <Show when={props.onGift && !ownsAll(props.p, props.bundle)}>
            <button
              class="giftbtn"
              aria-label={t`Gift this set`}
              use:floating={{ tooltip: { placement: "top", content: t`Gift this set` } }}
              onClick={() => props.onGift?.()}
            >
              <Symbol size={20}>redeem</Symbol>
            </button>
          </Show>
        </div>
      </div>
    </Tile>
  );
}

/**
 * One set on the shop home: its name with Buy all, then a row with the bundle
 * card first and every piece after it
 */
export function BundleSection(props: {
  p: ShopProfile;
  bundle: ShopBundle;
  onOpen: () => void;
  onBuy: () => void;
  onGift: () => void;
  children: JSX.Element;
}) {
  const { t } = useLingui();
  let rail!: HTMLDivElement;
  const [edge, setEdge] = createSignal({ start: true, end: false });
  const measure = () =>
    setEdge({ start: rail.scrollLeft < 4, end: rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 4 });
  onMount(() => {
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(rail);
    onCleanup(() => ro.disconnect());
  });
  const step = (dir: number) => rail.scrollBy({ left: dir * rail.clientWidth * 0.8, behavior: "smooth" });
  return (
    <Section>
      <div class="head">
        <button class="title" onClick={props.onOpen}>
          <h2>{props.bundle.name}</h2>
          <Symbol size={22}>chevron_right</Symbol>
        </button>
        <button class="all" onClick={props.onOpen}>
          <Trans>View set</Trans>
        </button>
      </div>
      <div class="wrap">
        <div class="rail" ref={rail} onScroll={measure}>
          <div class="cell wide">
            <BundleTile p={props.p} bundle={props.bundle} onOpen={props.onOpen} onBuy={props.onBuy} onGift={props.onGift} />
          </div>
          {props.children}
        </div>
        <Show when={!edge().start}>
          <button class="arrow left" aria-label={t`Back`} onClick={() => step(-1)}>
            <Symbol size={20}>arrow_back</Symbol>
          </button>
        </Show>
        <Show when={!edge().end}>
          <button class="arrow right" aria-label={t`More`} onClick={() => step(1)}>
            <Symbol size={20}>arrow_forward</Symbol>
          </button>
        </Show>
      </div>
    </Section>
  );
}

/** A set's own page, /shop/<bundle>: breadcrumb, title with Buy all, the bundle large and each piece */
export function BundlePage(props: {
  p: ShopProfile;
  bundle: ShopBundle;
  onBack: () => void;
  onBuy: () => void;
  onGift: () => void;
  children: JSX.Element;
}) {
  const { t } = useLingui();
  const name = () => props.bundle.name;
  return (
    <Page>
      <nav class="crumb">
        <button onClick={props.onBack}>
          <Symbol size={16}>arrow_back</Symbol>
          <Trans>Shop</Trans>
        </button>
        <span>/</span>
        <b>{props.bundle.name}</b>
      </nav>
      <header>
        <div class="txt">
          <h1>{props.bundle.name}</h1>
          <Show when={props.bundle.tagline}>
            <p>{props.bundle.tagline}</p>
          </Show>
        </div>
        <div class="headActions">
          <Show when={!ownsAll(props.p, props.bundle)}>
            <button class="all" onClick={props.onBuy}>
              {props.p.balance < bundlePrice(props.p, props.bundle) ? t`Buy Gang Coins` : t`Buy all: ${name()}`}
            </button>
          </Show>
          <button class="all" onClick={props.onGift}>
            <Symbol size={18}>redeem</Symbol>
            <Trans>Gift</Trans>
          </button>
        </div>
      </header>
      <BundleTile p={props.p} bundle={props.bundle} big onBuy={props.onBuy} onGift={props.onGift} />
      <h3>
        <Trans>In this set</Trans>
      </h3>
      {props.children}
    </Page>
  );
}

// ------------------------------------------------------------------ halo

// Coloured light behind the buy button: two blurred strips of colour drifting
// in opposite directions, faster and brighter under the pointer.
// Idea from micup's PremiumHalo (AGPL-3.0-or-later).
const HALO_CSS = `
.gangio-halo{position:relative;isolation:isolate;display:flex;flex:1;border-radius:12px}
.gangio-halo>.glow{position:absolute;inset:-4px -7px;z-index:-1;overflow:hidden;border-radius:inherit;opacity:.55;filter:blur(9px);pointer-events:none;transition:opacity .25s,transform .25s}
.gangio-halo>.glow::before,.gangio-halo>.glow::after{content:"";position:absolute;left:0;width:200%;height:50%}
.gangio-halo>.glow::before{top:0;background:repeating-linear-gradient(90deg,#5eead4,#7dd3fc 10%,#7C5CFF 20%,#f472b6 30%,#fbbf24 40%,#5eead4 50%);animation:gangioHaloL 10s linear infinite}
.gangio-halo>.glow::after{bottom:0;background:repeating-linear-gradient(90deg,#a5b4fc,#f9a8d4 10%,#5eead4 20%,#bae6fd 30%,#7C5CFF 40%,#a5b4fc 50%);transform:translateX(-50%);animation:gangioHaloR 10s linear infinite}
.gangio-halo:hover>.glow,.gangio-halo:focus-within>.glow{opacity:.85;transform:scale(1.04)}
.gangio-halo:hover>.glow::before,.gangio-halo:hover>.glow::after{animation-duration:3.5s}
.gangio-halo>button{position:relative;overflow:hidden}
.gangio-halo>button::after{content:"";position:absolute;inset:0;background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.28) 50%,transparent 65%);transform:translateX(-120%);transition:transform .7s cubic-bezier(.22,1,.36,1)}
.gangio-halo:hover>button::after{transform:translateX(120%)}
@keyframes gangioHaloL{to{transform:translateX(-50%)}}
@keyframes gangioHaloR{to{transform:translateX(0)}}
@media (prefers-reduced-motion:reduce){.gangio-halo>.glow::before,.gangio-halo>.glow::after{animation:none}}
`;
let haloStyled = false;

export function Halo(props: { children: JSX.Element }) {
  if (!haloStyled && typeof document !== "undefined") {
    haloStyled = true;
    const el = document.createElement("style");
    el.textContent = HALO_CSS;
    document.head.appendChild(el);
  }
  return (
    <span class="gangio-halo">
      <span class="glow" aria-hidden="true" />
      {props.children}
    </span>
  );
}

// ------------------------------------------------------------------ styles

/** The solid violet button the Genesis plans use */
const purchase = {
  height: "44px",
  padding: "0 18px",
  border: "none",
  borderRadius: "12px",
  font: "inherit",
  fontSize: "14.5px",
  fontWeight: 800,
  color: "#fff",
  background: "#7C5CFF",
  cursor: "pointer",
  transition: "filter 0.15s, transform 0.12s cubic-bezier(.23, 1, .32, 1)",
  "&:hover:not(:disabled)": { filter: "brightness(1.08)", transform: "translateY(-1px)" },
  "&:active:not(:disabled)": { transform: "scale(0.97)" },
  _disabled: { opacity: 0.5, cursor: "default" },
} as const;

/** The outlined secondary button beside a set's name */
const outline = {
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  height: "40px",
  padding: "0 16px",
  border: "1px solid var(--gangio-divider)",
  borderRadius: "12px",
  font: "inherit",
  fontSize: "14px",
  fontWeight: 700,
  color: "var(--md-sys-color-on-surface)",
  background: "var(--md-sys-color-surface-container-high)",
  cursor: "pointer",
  whiteSpace: "nowrap",
  transition: "background 0.15s",
  "&:hover": { background: "var(--md-sys-color-surface-container-highest)" },
} as const;

const Stage = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "28px",
    height: "340px",
    padding: "20px 24px",
    // a soft pool of the set's colour under the pieces
    background: "radial-gradient(70% 80% at 30% 45%, color-mix(in srgb, var(--accent) 16%, transparent), transparent 70%)",
    "& .avatar": { display: "grid", placeItems: "center", padding: "16px", flex: "none" },
    "& .side": { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "10px", minWidth: 0 },
    "& .extras": { display: "flex", flexWrap: "wrap", gap: "6px" },
    "& .extras span": {
      padding: "4px 10px",
      borderRadius: "999px",
      fontSize: "12.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "&[data-big]": { height: "320px", gap: "40px" },
    "&[data-show]": { paddingTop: "40px" },
    "@media (max-width: 640px)": { flexDirection: "column", height: "auto", gap: "12px" },
  },
});

const Tile = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    height: "100%",
    minWidth: 0,
    borderRadius: "20px",
    overflow: "hidden",
    // the set's own colour washes down its card
    background:
      "linear-gradient(165deg, color-mix(in srgb, var(--accent) 46%, var(--md-sys-color-surface-container)), color-mix(in srgb, var(--accent) 9%, var(--md-sys-color-surface-container-high)) 72%)",
    boxShadow: "0 22px 44px -24px rgba(0, 0, 0, 0.75), inset 0 0 0 1px rgba(255, 255, 255, 0.06)",
    animation: "gangioFadeUp 0.35s cubic-bezier(.22,1,.36,1) backwards",
    "& .open": {
      display: "block",
      flex: 1,
      padding: 0,
      border: "none",
      background: "none",
      font: "inherit",
      color: "inherit",
      cursor: "pointer",
      textAlign: "inherit",
    },
    "& .open:disabled": { cursor: "default" },
    "& .foot": { display: "flex", flexDirection: "column", gap: "4px", padding: "0 20px 20px" },
    "& .foot strong": { fontSize: "19px", fontWeight: 800, color: "var(--md-sys-color-on-surface)" },
    "& .price": { display: "flex", alignItems: "center", gap: "6px", fontSize: "15px", color: "var(--md-sys-color-on-surface)", marginBottom: "12px" },
    "& .price b": { fontWeight: 800 },
    "& .price s": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .price em": { fontStyle: "normal", fontSize: "13.5px", fontWeight: 800, color: "#10b981" },
    "& .owned": { display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13.5px", fontWeight: 700, color: "#10b981" },
    "& .actions": { display: "flex", alignItems: "center", gap: "10px" },
    "& .purchase": { ...purchase, width: "100%", background: "#7C5CFF" },
    "& .giftwide": {
      flex: 1,
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "8px",
      height: "44px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      transition: "background 0.15s, transform 0.12s",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 14%, var(--md-sys-color-surface-container-highest))" },
      "&:active": { transform: "scale(0.98)" },
    },
    "& .giftbtn": {
      display: "grid",
      placeItems: "center",
      flex: "none",
      width: "44px",
      height: "44px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      transition: "background 0.15s, transform 0.12s",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 14%, var(--md-sys-color-surface-container-highest))" },
      "&:active": { transform: "scale(0.95)" },
    },
  },
});

const Section = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    "& .head": { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" },
    "& .headActions": { display: "flex", gap: "8px" },
    "& .title": {
      display: "inline-flex",
      alignItems: "center",
      gap: "2px",
      padding: 0,
      border: "none",
      background: "none",
      color: "var(--md-sys-color-on-surface)",
      cursor: "pointer",
      textAlign: "left",
      "@media (max-width: 560px)": { "& h2": { fontSize: "21px !important" } },
      "& h2": { margin: 0, fontSize: "26px", fontWeight: 900, letterSpacing: "-0.01em" },
      "& span": { opacity: 0.5, transition: "opacity 0.15s, transform 0.15s" },
      "&:hover span": { opacity: 1, transform: "translateX(2px)" },
    },
    "& .all": outline,
    "& .wrap": { position: "relative" },
    "& .rail": {
      display: "flex",
      gap: "16px",
      overflowX: "auto",
      scrollSnapType: "x proximity",
      scrollbarWidth: "none",
      // keep the tiles' own z-index (the preview's message bubble) under the arrows
      isolation: "isolate",
      paddingBottom: "4px",
      "&::-webkit-scrollbar": { display: "none" },
    },
    "& .rail > *": { flex: "0 0 300px", scrollSnapAlign: "start" },
    "& .rail > .wide": { flex: "0 0 min(640px, 88%)" },
    "& .arrow": {
      position: "absolute",
      top: "50%",
      zIndex: 1,
      display: "grid",
      placeItems: "center",
      width: "40px",
      height: "40px",
      marginTop: "-20px",
      border: "none",
      borderRadius: "12px",
      color: "var(--md-sys-color-on-surface)",
      background: "color-mix(in srgb, var(--md-sys-color-surface-container-highest) 92%, transparent)",
      boxShadow: "0 8px 20px -8px rgba(0, 0, 0, 0.7)",
      cursor: "pointer",
      "&:hover": { filter: "brightness(1.15)" },
    },
    "& .arrow.left": { left: "8px" },
    "& .arrow.right": { right: "8px" },
  },
});

const Page = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "18px",
    "& .crumb": { display: "flex", alignItems: "center", gap: "8px", fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .crumb button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      padding: "4px 8px",
      border: "none",
      borderRadius: "8px",
      font: "inherit",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "none",
      cursor: "pointer",
      "&:hover": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .crumb b": { color: "var(--md-sys-color-on-surface)" },
    "& header": { display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" },
    "& h1": { margin: 0, fontSize: "34px", fontWeight: 900, color: "var(--md-sys-color-on-surface)" },
    "& header p": { margin: "6px 0 0", maxWidth: "560px", fontSize: "14.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .headActions": { display: "flex", gap: "8px" },
    "& .all": outline,
    "& h3": { margin: "8px 0 0", fontSize: "18px", fontWeight: 800, color: "var(--md-sys-color-on-surface)" },
  },
});
