import { Match, Show, Switch, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { Nameplate } from "@revolt/app/interface/Nameplate";
import { useClient } from "@revolt/client";
import { type ShopItem, type ShopProfile, shopBuy } from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Avatar, Dialog, DialogProps, StyledName } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Modals } from "../types";
import { VibeEmojis, VibeText } from "@revolt/app/interface/vibes/VibeEmojis";

const RARITY: Record<string, string> = {
  common: "148, 163, 184",
  rare: "34, 211, 238",
  epic: "167, 139, 250",
  legendary: "251, 191, 36",
};

/** The item drawn on you: a frame on your avatar, or a style on your name */
function ItemArt(props: { item: ShopItem; size: number; nameSize?: number }) {
  const client = useClient();
  const me = () => client().user;
  return (
    <Show
      when={props.item.type !== "nameplate"}
      fallback={
        <PlateArt>
          <Nameplate src={props.item.image ?? undefined} playing />
          <Avatar size={36} src={me()?.animatedAvatarURL} fallback={me()?.displayName} />
          <span>{me()?.displayName ?? "gangio"}</span>
        </PlateArt>
      }
    >
    <Show
      when={props.item.type !== "vibe"}
      fallback={
        <span style={{ display: "inline-flex", "flex-direction": "column", "align-items": "center", gap: "8px" }}>
          <VibeEmojis
            vibe={{ emojis: props.item.preset?.emojis ?? [], animation: props.item.style ?? "none", text: props.item.preset?.text ?? "" }}
            size={Math.max(22, Math.round(props.size / 3))}
            style={{ gap: "8px" }}
          />
          <span style={{ "font-size": "14px", "font-weight": 600, color: "var(--md-sys-color-on-surface-variant)" }}>
            <VibeText vibe={{ emojis: [], animation: props.item.style ?? "none", text: props.item.preset?.text ?? "" }} />
          </span>
        </span>
      }
    >
    <Show
      when={props.item.type === "frame"}
      fallback={
        <span style={{ "font-size": `${props.nameSize ?? 22}px`, "line-height": 1.4 }}>
          <StyledName
            style={
              props.item.type === "name_effect"
                ? { effect: props.item.style as never }
                : props.item.type === "name_font"
                  ? { font: props.item.style as never }
                  : { color: "#34d399" }
            }
          >
            {me()?.displayName ?? "gangio"}
          </StyledName>
        </span>
      }
    >
      <Avatar
        size={props.size}
        src={me()?.animatedAvatarURL}
        fallback={me()?.displayName}
        frame={props.item.image ?? undefined}
      />
    </Show>
    </Show>
    </Show>
  );
}

/**
 * Nameplate preview: a member list where you stand out with the plate, and
 * your user bar wearing it
 */
function PlateScene(props: { item: ShopItem }) {
  const client = useClient();
  const me = () => client().user;
  const others = [
    { n: "nova", c: "#f59e0b" },
    { n: "pixel", c: "#22d3ee" },
    { n: "mira", c: "#f472b6" },
    { n: "ozzy", c: "#a3e635" },
  ];
  const Other = (o: { n: string; c: string }) => (
    <div class="row">
      <span class="ph" style={{ background: o.c }}>
        {o.n.slice(0, 1).toUpperCase()}
      </span>
      <span class="nm">{o.n}</span>
    </div>
  );
  return (
    <Plates>
      <div class="list">
        <span class="cat">
          <Trans>Online</Trans> — 5
        </span>
        <Other {...others[0]} />
        <Other {...others[1]} />
        <div class="row me">
          <Nameplate src={props.item.image ?? undefined} playing dim />
          <Avatar size={32} src={me()?.animatedAvatarURL} fallback={me()?.displayName} />
          <span class="nm">{me()?.displayName ?? "gangio"}</span>
        </div>
        <Other {...others[2]} />
        <Other {...others[3]} />
      </div>
      <div class="bar">
        <Nameplate src={props.item.image ?? undefined} playing dim="strong" />
        <Avatar size={34} src={me()?.animatedAvatarURL} fallback={me()?.displayName} />
        <span class="who">
          <strong>{me()?.displayName ?? "gangio"}</strong>
          <small>
            <Trans>Online</Trans>
          </small>
        </span>
        <Symbol size={18}>mic</Symbol>
        <Symbol size={18}>headphones</Symbol>
        <Symbol size={18}>settings</Symbol>
      </div>
    </Plates>
  );
}

const Plates = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    width: "300px",
    animation: "gangioRise 0.5s cubic-bezier(.2,.8,.2,1) both",
    "& .list": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      padding: "12px 8px",
      borderRadius: "18px",
      background: "color-mix(in srgb, var(--md-sys-color-surface-container) 92%, transparent)",
      backdropFilter: "blur(14px)",
      boxShadow: "0 24px 50px -20px rgba(0, 0, 0, 0.7), inset 0 0 0 1px rgba(255, 255, 255, 0.06)",
    },
    "& .cat": {
      padding: "2px 8px 8px",
      fontSize: "11.5px",
      fontWeight: 800,
      letterSpacing: "0.05em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .row": {
      position: "relative",
      isolation: "isolate",
      overflow: "hidden",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      height: "44px",
      padding: "0 8px",
      borderRadius: "10px",
      opacity: 0.55,
    },
    "& .row.me": {
      opacity: 1,
      color: "#fff",
      transform: "scale(1.04)",
      boxShadow: "0 12px 28px -12px rgba(0, 0, 0, 0.8)",
    },
    "& .ph": {
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      borderRadius: "50%",
      fontSize: "13px",
      fontWeight: 900,
      color: "#111",
    },
    "& .nm": { fontSize: "15px", fontWeight: 700 },
    "& .bar": {
      position: "relative",
      isolation: "isolate",
      overflow: "hidden",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      height: "54px",
      padding: "0 12px 0 10px",
      borderRadius: "16px",
      color: "#fff",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "0 18px 40px -16px rgba(0, 0, 0, 0.75)",
    },
    "& .bar .who": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", lineHeight: 1.2 },
    "& .bar strong": { fontSize: "14px", fontWeight: 800 },
    "& .bar small": { fontSize: "12px", opacity: 0.75 },
  },
});

const PlateArt = styled("span", {
  base: {
    position: "relative",
    isolation: "isolate",
    overflow: "hidden",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    width: "290px",
    maxWidth: "100%",
    height: "56px",
    padding: "0 14px",
    borderRadius: "12px",
    fontSize: "17px",
    fontWeight: 800,
    textShadow: "0 1px 5px rgba(0, 0, 0, 0.6)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 16px 32px -14px rgba(0, 0, 0, 0.75)",
  },
});

function useLabels() {
  const { t } = useLingui();
  return {
    kind: (item: ShopItem) => {
      switch (item.type) {
        case "frame":
          return t`Avatar frame`;
        case "name_effect":
          return t`Name effect`;
        case "name_font":
          return t`Name font`;
        case "name_color":
          return t`Name colour`;
        case "vibe":
          return t`Typing Vibe`;
        case "nameplate":
          return t`Nameplate`;
      }
    },
    blurb: (item: ShopItem) => {
      switch (item.type) {
        case "frame":
          return t`Give your avatar a new look.`;
        case "vibe":
          return t`Everyone sees it while you type, with its own animation.`;
        case "nameplate":
          return t`Plays behind your name in the member list and on your user bar.`;
        default:
          return t`Make your name stand out.`;
      }
    },
    rarity: (item: ShopItem) => {
      switch (item.rarity) {
        case "common":
          return t`Common`;
        case "rare":
          return t`Rare`;
        case "epic":
          return t`Epic`;
        default:
          return t`Legendary`;
      }
    },
  };
}

/**
 * Item details: a big preview of how it looks on you, then buy or gift
 */
export function ShopItemModal(props: DialogProps & Modals & { type: "shop_item" }) {
  const { t } = useLingui();
  const client = useClient();
  const labels = useLabels();
  const { openModal } = useModals();
  const me = () => client().user;
  const owned = () => props.profile.owned.includes(props.item.id);

  const message = () =>
    props.item.type === "frame"
      ? t`Look at my new frame!`
      : props.item.type === "vibe"
        ? t`Watch me type…`
        : t`How does my name look?`;

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0} minWidth={760}>
      <Details style={{ "--rc": RARITY[props.item.rarity] ?? RARITY.common }}>
        <div class="side">
          <div class="art">
            <ItemArt item={props.item} size={132} nameSize={30} />
          </div>
          <div class="info">
            <span class="chips">
              <span class="rarity">
                <i />
                {labels.rarity(props.item)}
              </span>
              <span class="kind">{labels.kind(props.item)}</span>
            </span>
            <h2>{props.item.name}</h2>
            <p>{labels.blurb(props.item)}</p>
          </div>
          <div class="buy">
            <div class="using">
              <span>
                <Trans>Using Gang Coins</Trans>
              </span>
              <strong>
                <GangCoin size={16} /> {props.item.price.toLocaleString()}
              </strong>
            </div>
            <div class="row">
              <Show
                when={!owned()}
                fallback={
                  <button class="main owned" disabled>
                    <Symbol size={18} fill>check_circle</Symbol>
                    <Trans>You own this</Trans>
                  </button>
                }
              >
                <button
                  class="main"
                  onClick={() => {
                    props.onClose();
                    openModal({ type: "shop_checkout", item: props.item, balance: props.profile.balance, onDone: props.onBought });
                  }}
                >
                  <Trans>Buy</Trans> <GangCoin size={16} /> {props.item.price.toLocaleString()}
                </button>
              </Show>
              <button
                class="gift"
                aria-label={t`Send as a gift`}
                onClick={() => {
                  props.onClose();
                  openModal({ type: "shop_gift", item: props.item, balance: props.profile.balance, onSent: props.onGifted });
                }}
              >
                <Symbol size={20} fill>redeem</Symbol>
              </button>
            </div>
          </div>
        </div>

        <div class="scene" style={{ "--hero": "url('/assets/web/genesis_page/genesis_page_header_bg.webp')" }}>
          <button class="close" aria-label={t`Close`} onClick={props.onClose}>
            <Symbol size={18}>close</Symbol>
          </button>
          <Show when={props.item.type === "nameplate"} fallback={<>
          <div class="card">
            <div class="banner" />
            <div class="avatar">
              <Show
                when={props.item.type === "frame"}
                fallback={<Avatar size={72} src={me()?.animatedAvatarURL} fallback={me()?.displayName} />}
              >
                <ItemArt item={props.item} size={72} />
              </Show>
            </div>
            <div class="name">
              <Show when={props.item.type !== "frame" && props.item.type !== "vibe"} fallback={me()?.displayName}>
                <ItemArt item={props.item} size={0} nameSize={20} />
              </Show>
            </div>
            <div class="handle">{me()?.username}</div>
          </div>
          <div class="chat">
            <div class="msg">
              <Show
                when={props.item.type === "frame"}
                fallback={<Avatar size={38} src={me()?.animatedAvatarURL} fallback={me()?.displayName} />}
              >
                <ItemArt item={props.item} size={38} />
              </Show>
              <div>
                <div class="who">
                  <Show when={props.item.type !== "frame" && props.item.type !== "vibe"} fallback={<strong>{me()?.displayName}</strong>}>
                    <ItemArt item={props.item} size={0} nameSize={15} />
                  </Show>
                  <time>
                    <Trans>Today</Trans>
                  </time>
                </div>
                <span>{message()}</span>
                <Show when={props.item.type === "vibe"}>
                  <div style={{ display: "flex", "align-items": "center", gap: "6px", "margin-top": "8px", "font-size": "12.5px", color: "var(--md-sys-color-on-surface-variant)" }}>
                    <VibeEmojis vibe={{ emojis: props.item.preset?.emojis ?? [], animation: props.item.style ?? "none", text: "" }} size={15} />
                    <strong>{me()?.displayName}</strong>
                    <VibeText vibe={{ emojis: [], animation: props.item.style ?? "none", text: props.item.preset?.text ?? "" }} />
                  </div>
                </Show>
              </div>
            </div>
            <div class="composer">
              <Symbol size={18}>add_circle</Symbol>
              <span />
              <Symbol size={18}>sentiment_satisfied</Symbol>
            </div>
          </div>
          </>}>
            <PlateScene item={props.item} />
          </Show>
        </div>
      </Details>
    </Dialog>
  );
}

/**
 * Checkout: confirm the item, the price and immediate delivery before paying
 */
export function ShopCheckoutModal(props: DialogProps & Modals & { type: "shop_checkout" }) {
  const { t } = useLingui();
  const state = useState();
  const labels = useLabels();
  const [agree, setAgree] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const [done, setDone] = createSignal<ShopProfile>();

  const after = () => props.balance - props.item.price;
  const short = () => Math.max(0, props.item.price - props.balance);

  async function buy() {
    setBusy(true);
    setError();
    try {
      const next = await shopBuy(state.auth.getSession()?.token, props.item.id);
      setDone(next);
      props.onDone?.(next, props.item);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const bonusText = () => {
    const bonus = (done()?.challenge_bonus ?? 0).toLocaleString();
    return t`Challenge complete: +${bonus} Gang Coins for your first purchase!`;
  };

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0} minWidth={460}>
      <Checkout style={{ "--rc": RARITY[props.item.rarity] ?? RARITY.common }}>
        <header>
          <h2>
            <Switch fallback={<Trans>Checkout</Trans>}>
              <Match when={done()}>
                <Trans>Purchase complete</Trans>
              </Match>
            </Switch>
          </h2>
          <button class="close" aria-label={t`Close`} onClick={props.onClose}>
            <Symbol size={20}>close</Symbol>
          </button>
        </header>

        <div class="item">
          <div class="thumb">
            <ItemArt item={props.item} size={52} nameSize={14} />
          </div>
          <div class="what">
            <strong>{props.item.name}</strong>
            <span>{labels.kind(props.item)}</span>
          </div>
          <span class="price">
            <GangCoin size={16} /> {props.item.price.toLocaleString()}
          </span>
        </div>

        <Switch>
          <Match when={done()}>
            <div class="done">
              <span class="check">
                <Symbol size={26} fill>check</Symbol>
              </span>
              <strong>
                <Trans>It's yours!</Trans>
              </strong>
              <span>
                <Show when={props.item.type === "frame"} fallback={<Trans>It's on your name now.</Trans>}>
                  <Trans>It's on your avatar now.</Trans>
                </Show>
              </span>
              <Show when={done()?.challenge_bonus}>
                <span class="bonus">
                  <GangCoin size={14} /> {bonusText()}
                </span>
              </Show>
              <button class="pay" onClick={props.onClose}>
                <Trans>Done</Trans>
              </button>
            </div>
          </Match>
          <Match when={!done()}>
            <h3>
              <Trans>Payment method</Trans>
            </h3>
            <div class="method">
              <span>
                <Trans>Gang Coins balance</Trans>
              </span>
              <strong>
                <GangCoin size={16} /> {props.balance.toLocaleString()}
              </strong>
            </div>
            <div class="after" data-short={short() ? "" : undefined}>
              <Show
                when={short() === 0}
                fallback={
                  <>
                    <Trans>Not enough Gang Coins</Trans>
                    <span>
                      <GangCoin size={13} /> {(-after()).toLocaleString()}
                    </span>
                  </>
                }
              >
                <Trans>Balance after purchase</Trans>
                <span>
                  <GangCoin size={13} /> {after().toLocaleString()}
                </span>
              </Show>
            </div>

            <p class="legal">
              <Trans>
                I agree to the immediate delivery of my digital item and understand that, once
                it's delivered, this purchase can't be cancelled or refunded.
              </Trans>
            </p>
            <label class="agree">
              <input type="checkbox" checked={agree()} onChange={(e) => setAgree(e.currentTarget.checked)} />
              <Trans>I agree to the immediate delivery</Trans>
            </label>
            <p class="fine">
              {t`By clicking "Buy with Gang Coins", you agree to the Gang Coins & Shop Terms. You're getting a limited licence to use this item on Gangio, and Gang Coin purchases are non-refundable.`}{" "}
              <a href="/paid-services" target="_blank">
                <Trans>Read the terms</Trans>
              </a>
            </p>

            <Show when={error()}>
              <div class="error">{error()}</div>
            </Show>

            <div class="actions">
              <button class="pay" disabled={!agree() || short() > 0 || busy()} onClick={buy}>
                {busy() ? t`Buying…` : t`Buy with Gang Coins`}
              </button>
            </div>
          </Match>
        </Switch>
      </Checkout>
    </Dialog>
  );
}

const Details = styled("div", {
  base: {
    display: "flex",
    width: "min(880px, 94vw)",
    height: "min(540px, 86vh)",
    overflow: "hidden",
    borderRadius: "28px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-low)",
    "& .side": {
      flex: "0 0 320px",
      display: "flex",
      flexDirection: "column",
      padding: "24px",
      gap: "16px",
      background:
        "radial-gradient(80% 45% at 50% 22%, rgba(var(--rc), 0.22), transparent 70%), var(--md-sys-color-surface-container)",
    },
    "& .art": {
      flex: 1,
      display: "grid",
      placeItems: "center",
      minHeight: 0,
      filter: "drop-shadow(0 14px 30px rgba(0,0,0,0.45))",
      animation: "gangioPop 0.45s ease-out",
    },
    "& .info": { display: "flex", flexDirection: "column", gap: "4px" },
    "& .chips": { display: "flex", gap: "6px", alignItems: "center" },
    "& .rarity, & .kind": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      padding: "3px 9px",
      borderRadius: "999px",
      fontSize: "11px",
      fontWeight: 700,
      background: "var(--md-sys-color-surface-container-high)",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .rarity i": { width: "6px", height: "6px", borderRadius: "50%", background: "rgb(var(--rc))", boxShadow: "0 0 6px rgb(var(--rc))" },
    "& h2": { margin: "4px 0 0", fontSize: "24px", fontWeight: 900, letterSpacing: "-0.01em" },
    "& p": { margin: 0, fontSize: "14px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .buy": { display: "flex", flexDirection: "column", gap: "10px" },
    "& .using": { display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .using strong": { display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "18px", fontWeight: 800, color: "var(--md-sys-color-on-surface)" },
    "& .row": { display: "flex", gap: "8px" },
    "& .main": {
      flex: 1,
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "6px",
      height: "44px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "15px",
      fontWeight: 800,
      color: "#fff",
      background: "#10b981",
      transition: "filter 0.15s, transform 0.12s",
      _hover: { filter: "brightness(1.1)" },
      _active: { transform: "scale(0.98)" },
    },
    "& .main.owned": { cursor: "default", color: "var(--md-sys-color-on-surface-variant)", background: "var(--md-sys-color-surface-container-high)" },
    "& .gift": {
      display: "grid",
      placeItems: "center",
      width: "48px",
      height: "44px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background 0.15s, color 0.15s",
      _hover: { color: "#34d399", background: "rgba(16, 185, 129, 0.18)" },
    },
    "& .scene": {
      position: "relative",
      flex: 1,
      minWidth: 0,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: "0",
      overflow: "hidden",
    },
    "& .scene::before": {
      content: '""',
      position: "absolute",
      inset: "-30px",
      background: "var(--hero) center / cover",
      filter: "blur(18px) saturate(1.2)",
      opacity: 0.75,
    },
    "& .scene::after": {
      content: '""',
      position: "absolute",
      inset: 0,
      background: "radial-gradient(60% 60% at 50% 45%, rgba(var(--rc), 0.25), transparent 75%), rgba(0, 0, 0, 0.25)",
    },
    "& .scene > *": { position: "relative", zIndex: 1 },
    "& .close": {
      position: "absolute",
      top: "14px",
      right: "14px",
      display: "grid",
      placeItems: "center",
      width: "34px",
      height: "34px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "#fff",
      background: "rgba(0, 0, 0, 0.45)",
      backdropFilter: "blur(8px)",
      zIndex: 2,
    },
    "& .card": {
      width: "300px",
      paddingBottom: "18px",
      borderRadius: "18px",
      overflow: "hidden",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "0 24px 50px -20px rgba(0, 0, 0, 0.7)",
      animation: "gangioFadeUp 0.4s cubic-bezier(.22,1,.36,1) both",
    },
    "& .card .banner": {
      height: "84px",
      background: "linear-gradient(135deg, color-mix(in srgb, var(--md-sys-color-primary) 55%, #000), color-mix(in srgb, var(--md-sys-color-primary) 20%, #000))",
    },
    "& .card .avatar": {
      width: "fit-content",
      margin: "-40px 0 0 16px",
      padding: "5px",
      borderRadius: "50%",
      background: "var(--md-sys-color-surface-container)",
    },
    "& .card .name": { padding: "6px 18px 0", fontSize: "20px", fontWeight: 800 },
    "& .card .handle": { padding: "0 18px", fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .chat": {
      width: "320px",
      marginTop: "-22px",
      marginLeft: "120px",
      padding: "12px",
      borderRadius: "16px",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "0 24px 50px -20px rgba(0, 0, 0, 0.7)",
      animation: "gangioFadeUp 0.45s 0.08s cubic-bezier(.22,1,.36,1) both",
    },
    "& .msg": { display: "flex", gap: "10px", alignItems: "flex-start", fontSize: "14px" },
    "& .who": { display: "flex", alignItems: "baseline", gap: "8px" },
    "& .who time": { fontSize: "11px", color: "var(--md-sys-color-outline)" },
    "& .composer": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      marginTop: "12px",
      padding: "8px 12px",
      borderRadius: "12px",
      color: "var(--md-sys-color-outline)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .composer > span:nth-child(2)": { flex: 1 },
    "@media (max-width: 760px)": {
      flexDirection: "column",
      height: "auto",
      "& .side": { flex: "none" },
      "& .scene": { display: "none" },
    },
  },
});

const Checkout = styled("div", {
  base: {
    width: "min(480px, 94vw)",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    padding: "22px 24px 24px",
    borderRadius: "28px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    "& header": { display: "flex", alignItems: "center", justifyContent: "space-between" },
    "& h2": { margin: 0, fontSize: "22px", fontWeight: 900 },
    "& h3": { margin: "4px 0 -4px", fontSize: "14px", fontWeight: 800 },
    "& .close": {
      display: "grid",
      placeItems: "center",
      width: "34px",
      height: "34px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .item": { display: "flex", alignItems: "center", gap: "14px" },
    "& .thumb": {
      display: "grid",
      placeItems: "center",
      width: "72px",
      height: "72px",
      flexShrink: 0,
      overflow: "hidden",
      borderRadius: "16px",
      background: "radial-gradient(70% 70% at 50% 50%, rgba(var(--rc), 0.3), transparent 75%), var(--md-sys-color-surface-container-high)",
    },
    "& .what": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column" },
    "& .what strong": { fontSize: "16px" },
    "& .what span": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .price, & .method strong": { display: "inline-flex", alignItems: "center", gap: "5px", fontWeight: 800, fontVariantNumeric: "tabular-nums" },
    "& .method": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "14px 16px",
      borderRadius: "14px",
      fontSize: "14px",
      fontWeight: 600,
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1px rgba(16, 185, 129, 0.35)",
    },
    "& .after": { display: "flex", justifyContent: "space-between", fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)", marginTop: "-6px", padding: "0 4px" },
    "& .after span": { display: "inline-flex", alignItems: "center", gap: "4px", fontWeight: 700 },
    "& .after[data-short]": { color: "#fbbf24" },
    "& .legal, & .fine": { margin: 0, fontSize: "12px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
    "& .fine": { color: "var(--md-sys-color-outline)" },
    "& .fine a": { color: "var(--md-sys-color-primary)", fontWeight: 700, textDecoration: "none" },
    "& .agree": { display: "flex", alignItems: "center", gap: "10px", fontSize: "14px", fontWeight: 600, cursor: "pointer" },
    "& .agree input": { width: "18px", height: "18px", accentColor: "#10b981", cursor: "pointer" },
    "& .error": {
      padding: "10px 12px",
      borderRadius: "12px",
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-error)",
      background: "color-mix(in srgb, var(--md-sys-color-error) 12%, transparent)",
    },
    "& .actions": { display: "flex", justifyContent: "flex-end" },
    "& .pay": {
      height: "44px",
      padding: "0 22px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "15px",
      fontWeight: 800,
      color: "#fff",
      background: "#10b981",
      transition: "filter 0.15s, opacity 0.15s",
      _hover: { filter: "brightness(1.1)" },
      _disabled: { cursor: "not-allowed", opacity: 0.45, filter: "none" },
    },
    "& .done": { display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", padding: "8px 0 0", textAlign: "center", fontSize: "14px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .done strong": { fontSize: "18px", color: "var(--md-sys-color-on-surface)" },
    "& .done .check": {
      display: "grid",
      placeItems: "center",
      width: "52px",
      height: "52px",
      borderRadius: "50%",
      color: "#fff",
      background: "#10b981",
      boxShadow: "0 0 24px rgba(16, 185, 129, 0.6)",
      animation: "gangioPop 0.45s ease-out",
    },
    "& .done .bonus": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      marginTop: "4px",
      padding: "6px 12px",
      borderRadius: "999px",
      fontSize: "13px",
      fontWeight: 700,
      color: "#34d399",
      background: "rgba(16, 185, 129, 0.14)",
    },
    "& .done .pay": { marginTop: "12px", width: "100%" },
  },
});
