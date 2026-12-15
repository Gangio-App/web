import { For, JSX, Show } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import type { ShopBundle, ShopItem, ShopProfile } from "@revolt/common/lib/gangio";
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
 * Everything in the bundle worn at once: your avatar in the frame over your
 * member row with the nameplate, on the set's art
 */
export function BundleStage(props: { p: ShopProfile; bundle: ShopBundle; big?: boolean }) {
  const client = useClient();
  const items = () => bundleItems(props.p, props.bundle);
  const frame = () => items().find((i) => i.type === "frame")?.image ?? undefined;
  const plate = () => items().find((i) => i.type === "nameplate")?.image ?? undefined;
  const extras = () => items().filter((i) => i.type !== "frame" && i.type !== "nameplate");
  return (
    <Stage
      data-big={props.big ? "" : undefined}
      style={{
        "--accent": props.bundle.accent ?? "#8a0a1e",
        "background-image": props.bundle.art ? `url("${props.bundle.art}")` : undefined,
      }}
    >
      <div class="shade" />
      <Show when={frame()}>
        <div class="avatar">
          <Avatar
            size={props.big ? 104 : 76}
            src={client().user?.animatedAvatarURL}
            fallback={client().user?.displayName}
            frame={frame()}
          />
        </div>
      </Show>
      <Show when={plate()}>
        <div class="plate">
          <PlatePreview src={plate()} name={client().user?.displayName ?? "gangio"} />
        </div>
      </Show>
      <Show when={extras().length}>
        <div class="extras">
          <For each={extras()}>{(i) => <span>{i.name}</span>}</For>
        </div>
      </Show>
    </Stage>
  );
}

/** Wide card for one bundle: the composed preview, name, price, savings and the buy button */
export function BundleCard(props: {
  p: ShopProfile;
  bundle: ShopBundle;
  big?: boolean;
  busy?: boolean;
  onOpen?: () => void;
  onBuy: () => void;
}) {
  const { t } = useLingui();
  const count = () => props.bundle.items.length;
  const savings = () => bundleSavings(props.bundle);
  const partial = () => !ownsAll(props.p, props.bundle) && props.bundle.items.some((id) => props.p.owned.includes(id));
  return (
    <Wide data-card="" data-big={props.big ? "" : undefined}>
      <button
        class="open"
        disabled={!props.onOpen}
        aria-label={props.bundle.name}
        onClick={() => props.onOpen?.()}
      >
        <BundleStage p={props.p} bundle={props.bundle} big={props.big} />
      </button>
      <div class="foot">
        <div class="what">
          <strong>
            {props.bundle.name} <Trans>Bundle</Trans>
          </strong>
          <span>{t`${count()} items`}</span>
        </div>
        <Show
          when={!ownsAll(props.p, props.bundle)}
          fallback={
            <span class="owned">
              <Symbol size={16}>check_circle</Symbol>
              <Trans>Owned</Trans>
            </span>
          }
        >
          <div class="price">
            <GangCoin size={16} />
            <b>{bundlePrice(props.p, props.bundle).toLocaleString()}</b>
            <Show when={!partial() && props.bundle.full_price > props.bundle.price}>
              <s>{props.bundle.full_price.toLocaleString()}</s>
            </Show>
            <Show when={savings()}>
              <em>-{savings()}%</em>
            </Show>
          </div>
          <button class="buy" disabled={props.busy} onClick={props.onBuy}>
            <Show when={partial()} fallback={<Trans>Purchase</Trans>}>
              <Trans>Complete the set</Trans>
            </Show>
          </button>
        </Show>
      </div>
    </Wide>
  );
}

/** The bundles row on the shop home */
export function BundleBand(props: { p: ShopProfile; onOpen: (b: ShopBundle) => void; onBuy: (b: ShopBundle) => void }) {
  return (
    <Show when={props.p.bundles?.length}>
      <Band>
        <div class="head">
          <h2>
            <Trans>Bundles</Trans>
          </h2>
          <span>
            <Trans>Whole sets for less than buying each piece</Trans>
          </span>
        </div>
        <div class="grid">
          <For each={props.p.bundles}>
            {(b) => <BundleCard p={props.p} bundle={b} onOpen={() => props.onOpen(b)} onBuy={() => props.onBuy(b)} />}
          </For>
        </div>
      </Band>
    </Show>
  );
}

/** A set's own page, /shop/<bundle>: breadcrumb, hero with Buy all, the bundle large and each piece */
export function BundlePage(props: {
  p: ShopProfile;
  bundle: ShopBundle;
  onBack: () => void;
  onBuy: () => void;
  children: JSX.Element;
}) {
  const savings = () => bundleSavings(props.bundle);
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
      <header style={{ "--accent": props.bundle.accent ?? "#8a0a1e" }}>
        <div class="txt">
          <span class="eyebrow">
            <Trans>Collection</Trans>
          </span>
          <h1>{props.bundle.name}</h1>
          <Show when={props.bundle.tagline}>
            <p>{props.bundle.tagline}</p>
          </Show>
        </div>
        <Show when={!ownsAll(props.p, props.bundle)}>
          <button class="buy" onClick={props.onBuy}>
            <GangCoin size={16} />
            {bundlePrice(props.p, props.bundle).toLocaleString()}
            <span class="sep" />
            <Trans>Buy the bundle</Trans>
            <Show when={savings()}>
              <em>-{savings()}%</em>
            </Show>
          </button>
        </Show>
      </header>
      <BundleCard p={props.p} bundle={props.bundle} big onBuy={props.onBuy} />
      <h3>
        <Trans>In this bundle</Trans>
      </h3>
      {props.children}
    </Page>
  );
}

// ------------------------------------------------------------------ styles

const Stage = styled("div", {
  base: {
    position: "relative",
    isolation: "isolate",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "14px",
    height: "230px",
    padding: "18px",
    overflow: "hidden",
    backgroundColor: "color-mix(in srgb, var(--accent) 22%, #0d0b10)",
    backgroundSize: "cover",
    backgroundPosition: "center",
    // artwork backdrop: a soft pool of the set's colour behind the avatar
    "& .shade": {
      position: "absolute",
      inset: 0,
      zIndex: -1,
      background: "radial-gradient(60% 70% at 50% 38%, color-mix(in srgb, var(--accent) 45%, transparent), transparent 70%)",
    },
    "& .avatar": { display: "grid", placeItems: "center", padding: "12px" },
    "& .plate": { display: "flex", justifyContent: "center", width: "100%" },
    "& .extras": { display: "flex", flexWrap: "wrap", gap: "6px", justifyContent: "center" },
    "& .extras span": {
      padding: "3px 9px",
      borderRadius: "999px",
      fontSize: "12px",
      fontWeight: 700,
      color: "#fff",
      background: "rgba(0, 0, 0, 0.35)",
    },
    "&[data-big]": { height: "320px", gap: "22px" },
  },
});

const Wide = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    borderRadius: "20px",
    overflow: "hidden",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 22px 44px -24px rgba(0, 0, 0, 0.75), inset 0 0 0 1px rgba(255, 255, 255, 0.06)",
    animation: "gangioFadeUp 0.35s cubic-bezier(.22,1,.36,1) backwards",
    transition: "transform 0.25s cubic-bezier(.2,.8,.2,1)",
    "&:hover": { transform: "translateY(-2px)" },
    "& .open": {
      display: "block",
      padding: 0,
      border: "none",
      background: "none",
      font: "inherit",
      color: "inherit",
      cursor: "pointer",
      textAlign: "inherit",
    },
    "& .open:disabled": { cursor: "default" },
    "& .foot": { display: "flex", alignItems: "center", gap: "12px", padding: "14px 16px" },
    "& .what": { display: "flex", flexDirection: "column", gap: "2px", flex: 1, minWidth: 0 },
    "& .what strong": { fontSize: "16px", fontWeight: 800, color: "var(--md-sys-color-on-surface)" },
    "& .what span": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .price": { display: "flex", alignItems: "center", gap: "6px", fontSize: "15px", color: "var(--md-sys-color-on-surface)" },
    "& .price b": { fontWeight: 800 },
    "& .price s": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .price em": {
      fontStyle: "normal",
      fontSize: "11.5px",
      fontWeight: 800,
      padding: "2px 7px",
      borderRadius: "999px",
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 16%, transparent)",
    },
    "& .buy": {
      height: "38px",
      padding: "0 18px",
      border: "none",
      borderRadius: "12px",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      cursor: "pointer",
      transition: "filter 0.15s",
      "&:hover": { filter: "brightness(1.08)" },
      _disabled: { opacity: 0.5, cursor: "default" },
    },
    "& .owned": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      fontSize: "13.5px",
      fontWeight: 700,
      color: "#10b981",
    },
  },
});

const Band = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    "& .head": { display: "flex", alignItems: "baseline", gap: "12px", flexWrap: "wrap" },
    "& .head h2": { margin: 0, fontSize: "20px", fontWeight: 900, color: "var(--md-sys-color-on-surface)" },
    "& .head span": { fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .grid": { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: "16px" },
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
    "& header": {
      display: "flex",
      alignItems: "flex-end",
      justifyContent: "space-between",
      gap: "16px",
      flexWrap: "wrap",
    },
    "& .eyebrow": {
      fontSize: "11.5px",
      fontWeight: 800,
      letterSpacing: "0.08em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-primary)",
    },
    "& h1": { margin: "4px 0 0", fontSize: "34px", fontWeight: 900, color: "var(--md-sys-color-on-surface)" },
    "& header p": { margin: "6px 0 0", maxWidth: "520px", fontSize: "14.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& header .buy": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "44px",
      padding: "0 18px",
      border: "none",
      borderRadius: "12px",
      font: "inherit",
      fontSize: "14.5px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      cursor: "pointer",
      "&:hover": { filter: "brightness(1.08)" },
    },
    "& header .buy .sep": { width: "1px", height: "18px", background: "currentColor", opacity: 0.3 },
    "& header .buy em": { fontStyle: "normal", fontSize: "12px", opacity: 0.85 },
    "& h3": { margin: "8px 0 0", fontSize: "17px", fontWeight: 800, color: "var(--md-sys-color-on-surface)" },
  },
});
