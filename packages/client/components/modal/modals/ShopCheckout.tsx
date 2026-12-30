import { GhostSheet } from "@revolt/app/interface/GhostStickers";
import { For, Match, Show, Suspense, Switch, createSignal, lazy } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { User } from "stoat.js";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { Nameplate } from "@revolt/app/interface/Nameplate";
import { useClient } from "@revolt/client";
import { type ShopItem, type ShopProfile, shopBuy, shopBuyBundle } from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Avatar, Dialog, DialogProps, StyledName } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Modals } from "../types";
import { VibeEmojis, VibeText } from "@revolt/app/interface/vibes/VibeEmojis";
import { effectPoster, profileEffectOf, profileFrameOf } from "@revolt/common/lib/gangio";
import { ProfileEffectOverlay } from "@revolt/app/interface/ProfileEffect";
import { ProfileFrameOverlay } from "@revolt/app/interface/ProfileFrame";
import { RoomItemArt, roomSlot } from "../../../src/interface/ShopRoomItems";
import { showTogether } from "../../rtc/room/outfit";

/** It brings the 3D code, so it comes in when a room item is opened */
const RoomItemStage = lazy(() => import("./RoomItemStage"));

const RARITY: Record<string, string> = {
  common: "148, 163, 184",
  rare: "34, 211, 238",
  epic: "167, 139, 250",
  legendary: "251, 191, 36",
  mythic: "255, 104, 210",
};

/** The item drawn on you: a frame on your avatar, or a style on your name */
function ItemArt(props: { recipient?: User; item: ShopItem; size: number; nameSize?: number }) {
  const client = useClient();
  const me = () => props.recipient ?? client().user;
  if (props.item.type === "sticker_pack") return <img src="/stickers/snow-day/wave-still.webp" width={props.size} alt={props.item.name} />;
  if (props.item.type === "room_item") return <RoomItemArt item={props.item} size={Math.max(props.size, 56)} />;
  if (props.item.type === "profile_effect") {
    const poster = effectPoster(profileEffectOf(props.item));
    return poster ? (
      <img src={poster} alt="" style={{ width: `${Math.max(props.size, 52)}px`, height: `${Math.max(props.size, 52)}px`, "object-fit": "contain" }} />
    ) : (
      <Symbol size={Math.max(props.size / 2, 32)}>auto_awesome</Symbol>
    );
  }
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
function PlateScene(props: { recipient?: User; item: ShopItem }) {
  const client = useClient();
  const me = () => props.recipient ?? client().user;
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
        case "profile_frame":
          return t`Profile frame`;
        case "profile_effect":
          return t`Profile effect`;
        case "sticker_pack": return t`Stickers`;
        case "room_item":
          return t`Voice room outfit`;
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
        case "profile_frame":
          return t`Wraps your whole profile card, for everyone who opens it.`;
        case "profile_effect":
          return t`An animation that plays over your profile card whenever someone opens it.`;
        case "sticker_pack": return t`Send stickers in chat or react in rooms and streams.`;
        case "room_item":
          return t`Your character wears it in 3D voice rooms.`;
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
        case "mythic":
          return t`Mythic`;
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
  const me = () => props.recipient ?? client().user;
  const navigate = useNavigate();
  const cost = () => props.recipient ? props.item.price : priceOf(props.item);
  const giftLabel = () => {
    const name = props.recipient?.displayName || props.recipient?.username;
    return t`Gift to ${name}`;
  };
  function gift() {
    props.onClose();
    openModal({
      type: "shop_gift",
      item: props.item,
      balance: props.profile.balance,
      recipient: props.recipient,
      onSent: props.onGifted,
    });
  }
  const owned = () => props.profile.owned.includes(props.item.id);
  const priceOf = (item: ShopItem) => Math.round(item.price * (1 - (props.profile.genesis_discount ?? 0)));
  const short = () => Math.max(0, cost() - props.profile.balance);

  const room = () => props.item.type === "room_item";
  /** Pieces tried on together with this one */
  const [also, setAlso] = createSignal<string[]>([]);
  const toggle = (id: string) => setAlso((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
  /** The best match for each other part of the body: the same set first, then what has most in common */
  const matches = () => {
    const kin = (i: ShopItem) =>
      (i.id.split("-")[2] === props.item.id.split("-")[2] ? 10 : 0) +
      (i.tags ?? []).filter((x) => props.item.tags?.includes(x)).length;
    const best = new Map<string, ShopItem>();
    for (const i of props.profile.items) {
      if (i.type !== "room_item" || !showTogether(i.id, props.item.id)) continue;
      const now = best.get(roomSlot(i));
      if (!now || kin(i) > kin(now)) best.set(roomSlot(i), i);
    }
    // all of them can be tried on at once, so they have to go with each other too
    const picks: ShopItem[] = [];
    for (const i of [...best.values()].sort((a, b) => kin(b) - kin(a)))
      if (picks.length < 3 && picks.every((p) => showTogether(p.id, i.id))) picks.push(i);
    return picks;
  };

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
          {/* room items are worn by your character in the scene */}
          <Show when={!room()}>
            <div class="art">
              <ItemArt recipient={props.recipient} item={props.item} size={132} nameSize={30} />
            </div>
          </Show>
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
            <Show when={room() && roomSlot(props.item) === "hand"}>
              <p>
                <Trans>You put it away while you play 8-ball.</Trans>
              </p>
            </Show>
          </div>
          <Show when={!props.recipient && room() && matches().length}>
            <div class="with">
              <span>
                <Trans>Try it with</Trans>
              </span>
              <div>
                <For each={matches()}>
                  {(item) => (
                    <button type="button" aria-pressed={also().includes(item.id)} onClick={() => toggle(item.id)}>
                      <RoomItemArt item={item} size={84} />
                      <strong>{item.name}</strong>
                      <Show
                        when={!props.profile.owned.includes(item.id)}
                        fallback={
                          <small>
                            <Trans>Owned</Trans>
                          </small>
                        }
                      >
                        <small>
                          <GangCoin size={12} /> {priceOf(item).toLocaleString()}
                        </small>
                      </Show>
                    </button>
                  )}
                </For>
              </div>
            </div>
          </Show>
          <div class="buy">
            <div class="using">
              <span>
                <Trans>Using Gang Coins</Trans>
              </span>
              <strong>
                <GangCoin size={16} /> {cost().toLocaleString()}
                <Show when={cost() < props.item.price}>
                  <s>{props.item.price.toLocaleString()}</s>
                </Show>
              </strong>
            </div>
            <Show when={!props.recipient && !owned() && short()}>
              <span class="need">
                <Trans>You need {short().toLocaleString()} more</Trans>
              </span>
            </Show>
            <div class="row">
              <Show when={props.recipient} fallback={
                <>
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
                        if (cost() > props.profile.balance) return navigate("/gang-coins/buy");
                        openModal({ type: "shop_checkout", item: { ...props.item, price: cost() }, balance: props.profile.balance, onDone: props.onBought });
                      }}
                    >
                      <Show when={cost() <= props.profile.balance} fallback={<Trans>Buy Gang Coins</Trans>}><Trans>Buy</Trans> <GangCoin size={16} /> {cost().toLocaleString()}</Show>
                    </button>
                  </Show>
                  <button class="gift" aria-label={t`Send as a gift`} onClick={gift}>
                    <Symbol size={20} fill>redeem</Symbol>
                  </button>
                </>
              }>
                <button class="main" type="button" onClick={gift} title={giftLabel()} style={{ "min-width": "0" }}>
                  <Symbol size={20} fill>redeem</Symbol>
                  <span style={{ overflow: "hidden", "text-overflow": "ellipsis", "white-space": "nowrap" }}>
                    {giftLabel()}
                  </span>
                </button>
              </Show>
            </div>
          </div>
        </div>

        <div
          class="scene"
          data-effect={props.item.type === "profile_effect" ? "" : undefined}
          data-room={room() ? "" : undefined}
          style={{ "--hero": room() ? "url('/rooms/view-lounge.webp')" : "url('/assets/web/genesis_page/genesis_page_header_bg.webp')" }}
        >
          <button class="close" aria-label={t`Close`} onClick={props.onClose}>
            <Symbol size={18}>close</Symbol>
          </button>
          <Show when={room()}>
            <Suspense>
              <RoomItemStage item={props.item} also={also()} />
            </Suspense>
          </Show>
          <Show when={props.item.type === "sticker_pack"}><GhostSheet large /></Show>
          <Show when={!room() && props.item.type !== "sticker_pack"}>
          <Show when={props.item.type === "nameplate"} fallback={<>
          <div class="card" style={{ position: "relative", overflow: "visible" }}>
            <ProfileFrameOverlay frame={profileFrameOf(props.item)} scale={0.6} />
            <ProfileEffectOverlay effect={profileEffectOf(props.item)} loop />
            <div class="banner" />
            <div class="avatar" data-fx-anchor="">
              <Show
                when={props.item.type === "frame"}
                fallback={<Avatar size={72} src={me()?.animatedAvatarURL} fallback={me()?.displayName} />}
              >
                <ItemArt recipient={props.recipient} item={props.item} size={72} />
              </Show>
            </div>
            <div class="name">
              <Show when={props.item.type !== "frame" && props.item.type !== "vibe" && props.item.type !== "profile_frame" && props.item.type !== "profile_effect"} fallback={me()?.displayName}>
                <ItemArt recipient={props.recipient} item={props.item} size={0} nameSize={20} />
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
                <ItemArt recipient={props.recipient} item={props.item} size={38} />
              </Show>
              <div>
                <div class="who">
                  <Show when={props.item.type !== "frame" && props.item.type !== "vibe" && props.item.type !== "profile_frame" && props.item.type !== "profile_effect"} fallback={<strong>{me()?.displayName}</strong>}>
                    <ItemArt recipient={props.recipient} item={props.item} size={0} nameSize={15} />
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
            <PlateScene recipient={props.recipient} item={props.item} />
          </Show>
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

  const navigate = useNavigate();
  const after = () => props.balance - props.item.price;
  const blocker = () =>
    props.item.price > props.balance
      ? t`Not enough Gang Coins yet`
      : !agree()
        ? t`Tick the box above first`
        : undefined;
  const short = () => Math.max(0, props.item.price - props.balance);

  async function buy() {
    setBusy(true);
    setError();
    try {
      const token = state.auth.getSession()?.token;
      const next = props.bundle ? await shopBuyBundle(token, props.bundle.id) : await shopBuy(token, props.item.id);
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

        <div class="item" data-plate={props.item.type === "nameplate" ? "" : undefined}>
          <div class="thumb">
            <ItemArt item={props.item} size={52} nameSize={14} />
          </div>
          <div class="what">
            <strong>{props.item.name}</strong>
            <span>
              <Show when={props.bundle} fallback={labels.kind(props.item)}>
                {(b) => {
                  const count = b().items.length;
                  return t`Bundle · ${count} items`;
                }}
              </Show>
            </span>
          </div>
          <span class="price">
            <GangCoin size={16} /> {props.item.price.toLocaleString()}
          </span>
        </div>

        <Switch>
          <Match when={done()}>
            <div class="done">
              <span class="check">
                <i class="ring" />
                <i class="ring two" />
                <Symbol size={28} fill>check</Symbol>
              </span>
              <strong>
                <Trans>It's yours!</Trans>
              </strong>
              <span>
                <Switch fallback={<Trans>It's on your name now.</Trans>}>
                  <Match when={props.bundle}>
                    <Trans>Every piece is yours, and you're wearing them now.</Trans>
                  </Match>
                  <Match when={props.item.type === "frame"}>
                    <Trans>It's on your avatar now.</Trans>
                  </Match>
                  <Match when={props.item.type === "profile_frame"}>
                    <Trans>It's around your profile now.</Trans>
                  </Match>
                  <Match when={props.item.type === "profile_effect"}>
                    <Trans>It plays on your profile now.</Trans>
                  </Match>
                  <Match when={props.item.type === "room_item"}>
                    <Trans>Put it on in the shop, or under Outfit in a voice room.</Trans>
                  </Match>
                  <Match when={props.item.type === "nameplate"}>
                    <Trans>Wear it from Decorations or the shop.</Trans>
                  </Match>
                </Switch>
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
            <div class="method" data-short={short() ? "" : undefined}>
              <span class="radio">
                <i />
              </span>
              <span class="coin">
                <GangCoin size={22} />
              </span>
              <span class="label">
                <Trans>Gang Coins balance</Trans>
              </span>
              <strong>{props.balance.toLocaleString()}</strong>
            </div>
            {/* how much of your balance this uses */}
            <div class="meter" data-short={short() ? "" : undefined}>
              <span style={{ width: `${Math.min(100, (props.item.price / Math.max(1, props.balance)) * 100)}%` }} />
            </div>
            <div class="after" data-short={short() ? "" : undefined}>
              <Show
                when={short() === 0}
                fallback={
                  <>
                    <span class="need">
                      <Trans>You need {short().toLocaleString()} more</Trans>
                    </span>
                    <button
                      class="earn"
                      onClick={() => {
                        props.onClose();
                        navigate("/shop?tab=earn");
                      }}
                    >
                      <Symbol size={16}>bolt</Symbol>
                      <Trans>Earn coins</Trans>
                    </button>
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
            <label class="agree" data-on={agree() ? "" : undefined}>
              <input type="checkbox" checked={agree()} onChange={(e) => setAgree(e.currentTarget.checked)} />
              <span class="box">
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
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
              {/* a disabled button gets no hover, so the wrapper carries the reason */}
              <span
                class="paywrap"
                use:floating={{
                  tooltip: blocker()
                    ? { placement: "top", content: blocker()! }
                    : undefined,
                }}
              >
                <button class="pay" disabled={busy() || (!short() && !!blocker())} onClick={() => { if (!short()) return buy(); props.onClose(); navigate("/gang-coins/buy"); }}>
                  <Show when={!busy()} fallback={<span class="spin" />}>
                    <GangCoin size={18} />
                  </Show>
                  {short() ? t`Buy Gang Coins` : busy() ? t`Buying…` : t`Buy with Gang Coins`}
                </button>
              </span>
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
      background: "#7c5cff",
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
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .using s": { fontSize: "14px", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
    "& .need": { marginTop: "-4px", fontSize: "13px", fontWeight: 600, color: "#e5484d", textAlign: "right" },
    "& .with": { flex: 1, minHeight: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: "8px" },
    "& .with > span": { fontSize: "13px", fontWeight: 700, color: "var(--md-sys-color-on-surface-variant)" },
    "& .with > div": { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "8px" },
    "& .with button": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "4px",
      minWidth: 0,
      padding: "10px 6px 11px",
      border: "none",
      borderRadius: "14px",
      cursor: "pointer",
      font: "inherit",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background 0.15s, box-shadow 0.15s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
      _focusVisible: { outline: "2px solid #7c5cff", outlineOffset: "2px" },
    },
    "& .with button[aria-pressed=true]": { boxShadow: "inset 0 0 0 2px #7c5cff" },
    "& .with strong": { flex: 1, display: "grid", placeItems: "center", fontSize: "12.5px", fontWeight: 700, lineHeight: 1.2, textAlign: "center", textWrap: "balance" },
    "& .with img": { maxWidth: "100%" },
    "& .with small": { display: "inline-flex", alignItems: "center", gap: "3px", fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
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
    "& .scene[data-room]::before": { filter: "blur(5px)", opacity: 0.9 },
    // the rule above would put it in the middle
    "& .scene > .close": {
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
    "& .scene[data-effect] .card": {
      width: "min(244px, 42vh, 90%)", aspectRatio: "9 / 16", boxSizing: "border-box", flex: "none",
      "& .banner": { borderRadius: "18px 18px 0 0" },
      "& .name, & .handle": { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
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
      "& .scene:not([data-room]):not([data-effect])": { display: "none" },
      "& .scene[data-effect]": { order: -1, flex: "none", paddingBlock: "14px" },
      "& .scene[data-effect] .card": { width: "clamp(128px, 22vh, 184px)" },
      // your character comes first, the text below it
      "& .scene[data-room]": { order: -1, flex: "none", height: "min(300px, 38vh)" },
      maxHeight: "88vh",
      overflowY: "auto",
    },
  },
});

const Checkout = styled("div", {
  base: {
    position: "relative",
    width: "min(480px, 94vw)",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    padding: "22px 24px 24px",
    borderRadius: "28px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.06)",
    // each block rises in, one after another
    "& > *": { animation: "gangioRise 0.4s cubic-bezier(.2,.8,.2,1) backwards" },
    "& > :nth-child(2)": { animationDelay: "40ms" },
    "& > :nth-child(3)": { animationDelay: "80ms" },
    "& > :nth-child(4)": { animationDelay: "120ms" },
    "& > :nth-child(5)": { animationDelay: "160ms" },
    "& > :nth-child(6)": { animationDelay: "200ms" },
    "& > :nth-child(n+7)": { animationDelay: "240ms" },
    "& header": { display: "flex", alignItems: "center", justifyContent: "space-between" },
    "& h2": { margin: 0, fontSize: "22px", fontWeight: 900 },
    "& h3": { margin: "4px 0 -4px", fontSize: "12px", fontWeight: 800, letterSpacing: "0.05em", textTransform: "uppercase", color: "var(--md-sys-color-on-surface-variant)" },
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
      transition: "background 0.15s, transform 0.25s cubic-bezier(.34,1.56,.64,1)",
      _hover: { background: "var(--md-sys-color-surface-container-high)", transform: "rotate(90deg)" },
    },

    // the item: thumb, name, price
    "& .item": {
      display: "flex",
      alignItems: "center",
      gap: "14px",
      padding: "12px",
      borderRadius: "18px",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1px rgba(var(--rc), 0.25)",
    },
    "& .thumb": {
      display: "grid",
      placeItems: "center",
      width: "72px",
      height: "72px",
      flexShrink: 0,
      overflow: "hidden",
      borderRadius: "14px",
      background: "radial-gradient(70% 70% at 50% 50%, rgba(var(--rc), 0.3), transparent 75%), var(--md-sys-color-surface-container-highest)",
    },
    // a nameplate is wide: it gets the whole top row
    "& .item[data-plate]": { flexWrap: "wrap" },
    "& .item[data-plate] .thumb": { width: "100%", height: "auto", background: "none", overflow: "visible" },
    "& .item[data-plate] .thumb > *": { width: "100%" },
    "& .what": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column" },
    "& .what strong": { fontSize: "17px", fontWeight: 900 },
    "& .what span": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .price": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "6px 12px",
      borderRadius: "999px",
      fontSize: "16px",
      fontWeight: 900,
      fontVariantNumeric: "tabular-nums",
      background: "var(--md-sys-color-surface-container-highest)",
    },

    // payment method: a selected radio card
    "& .method": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "12px 16px",
      borderRadius: "16px",
      fontSize: "14px",
      fontWeight: 700,
      background: "color-mix(in srgb, #10b981 7%, var(--md-sys-color-surface-container-high))",
      boxShadow: "inset 0 0 0 1.5px #10b981",
    },
    "& .method[data-short]": {
      background: "color-mix(in srgb, #f59e0b 7%, var(--md-sys-color-surface-container-high))",
      boxShadow: "inset 0 0 0 1.5px #f59e0b",
    },
    "& .radio": {
      display: "grid",
      placeItems: "center",
      width: "18px",
      height: "18px",
      borderRadius: "50%",
      boxShadow: "inset 0 0 0 2px #10b981",
    },
    "& .method[data-short] .radio": { boxShadow: "inset 0 0 0 2px #f59e0b" },
    "& .radio i": { width: "8px", height: "8px", borderRadius: "50%", background: "#10b981", animation: "gangioPop 0.35s ease-out" },
    "& .method[data-short] .radio i": { background: "#f59e0b" },
    "& .method .coin": { display: "grid", placeItems: "center", animation: "gangioFloat 3s ease-in-out infinite" },
    "& .method .label": { flex: 1 },
    "& .method strong": { fontSize: "18px", fontWeight: 900, fontVariantNumeric: "tabular-nums" },
    "& .meter": { height: "6px", marginTop: "-4px", borderRadius: "999px", overflow: "hidden", background: "var(--md-sys-color-surface-container-highest)" },
    "& .meter span": {
      display: "block",
      height: "100%",
      borderRadius: "inherit",
      background: "#10b981",
      transformOrigin: "left",
      animation: "gangioFill 0.8s 0.2s cubic-bezier(.2,.8,.2,1) backwards",
    },
    "& .meter[data-short] span": { background: "#f59e0b" },
    "& .after": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "10px",
      minHeight: "30px",
      fontSize: "12.5px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface-variant)",
      marginTop: "-6px",
      padding: "0 2px",
    },
    "& .after > span:not(.need)": { display: "inline-flex", alignItems: "center", gap: "4px", fontWeight: 800 },
    "& .after[data-short] .need": { color: "#fbbf24", fontWeight: 800 },
    "& .earn": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      height: "30px",
      padding: "0 12px",
      border: "none",
      borderRadius: "999px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "12.5px",
      fontWeight: 800,
      color: "#1a1206",
      background: "#fbbf24",
      transition: "transform 0.15s cubic-bezier(.34,1.56,.64,1)",
      _hover: { transform: "translateY(-1px) scale(1.03)" },
    },
    "& .legal, & .fine": { margin: 0, fontSize: "12px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
    "& .fine": { color: "var(--md-sys-color-outline)" },
    "& .fine a": { color: "var(--md-sys-color-primary)", fontWeight: 700, textDecoration: "none", _hover: { textDecoration: "underline" } },

    // our own checkbox with a drawn tick
    "& .agree": {
      position: "relative",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "10px 12px",
      borderRadius: "12px",
      fontSize: "14px",
      fontWeight: 700,
      cursor: "pointer",
      transition: "background 0.15s",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .agree input": { position: "absolute", opacity: 0, pointerEvents: "none" },
    "& .agree .box": {
      display: "grid",
      placeItems: "center",
      width: "22px",
      height: "22px",
      flexShrink: 0,
      borderRadius: "7px",
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-outline)",
      transition: "background 0.18s, box-shadow 0.18s, transform 0.25s cubic-bezier(.34,1.56,.64,1)",
    },
    "& .agree .box path": {
      fill: "none",
      stroke: "#fff",
      strokeWidth: 3,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeDasharray: 24,
      strokeDashoffset: 24,
      transition: "stroke-dashoffset 0.3s 0.05s ease-out",
    },
    "& .agree[data-on] .box": { background: "#10b981", boxShadow: "inset 0 0 0 2px #10b981", transform: "scale(1.08)" },
    "& .agree[data-on] .box path": { strokeDashoffset: 0 },
    "& .agree input:focus-visible + .box": { outline: "2px solid var(--md-sys-color-primary)", outlineOffset: "2px" },

    "& .error": {
      padding: "10px 12px",
      borderRadius: "12px",
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-error)",
      background: "color-mix(in srgb, var(--md-sys-color-error) 12%, transparent)",
    },
    "& .actions": { display: "flex" },
    "& .paywrap": { display: "flex", flex: 1 },

    // the buy button: full width, a light sweeps across on hover, presses in
    "& .pay": {
      position: "relative",
      overflow: "hidden",
      flex: 1,
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "10px",
      height: "50px",
      padding: "0 22px",
      border: "none",
      borderRadius: "14px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "15.5px",
      fontWeight: 900,
      color: "#fff",
      background: "#10b981",
      boxShadow: "0 12px 26px -12px rgba(16, 185, 129, 0.9)",
      transition: "filter 0.15s, opacity 0.2s, transform 0.15s cubic-bezier(.34,1.56,.64,1), box-shadow 0.2s",
      "&::after": {
        content: '""',
        position: "absolute",
        top: 0,
        bottom: 0,
        left: "-60%",
        width: "45%",
        background: "linear-gradient(100deg, transparent, rgba(255, 255, 255, 0.35), transparent)",
        transform: "skewX(-20deg)",
        opacity: 0,
      },
      "&:hover:not(:disabled)": { filter: "brightness(1.06)", transform: "translateY(-1px)" },
      "&:hover:not(:disabled)::after": { animation: "gangioSweep 0.9s cubic-bezier(.4,0,.2,1)" },
      "&:active:not(:disabled)": { transform: "scale(0.97)" },
      _disabled: { cursor: "not-allowed", opacity: 0.45, filter: "saturate(0.6)", boxShadow: "none" },
    },
    "& .spin": {
      width: "18px",
      height: "18px",
      borderRadius: "50%",
      border: "2.5px solid rgba(255, 255, 255, 0.35)",
      borderTopColor: "#fff",
      animation: "spin 0.7s linear infinite",
    },

    // done: the tick pops with two rings going out
    "& .done": { display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", padding: "8px 0 0", textAlign: "center", fontSize: "14px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .done strong": { fontSize: "20px", fontWeight: 900, color: "var(--md-sys-color-on-surface)" },
    "& .done .check": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      width: "60px",
      height: "60px",
      marginBottom: "6px",
      borderRadius: "50%",
      color: "#fff",
      background: "#10b981",
      animation: "gangioBadgePop 0.6s cubic-bezier(.2,.9,.3,1.3) both",
    },
    "& .done .ring": {
      position: "absolute",
      inset: 0,
      borderRadius: "50%",
      border: "2px solid #10b981",
      animation: "gangioRing 1.2s ease-out 0.2s both",
    },
    "& .done .ring.two": { animationDelay: "0.45s" },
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
    // .pay is flex: 1 for the checkout row; in this column that squashed it flat
    "& .done .pay": { flex: "none", marginTop: "14px", width: "100%" },
    "@media (prefers-reduced-motion: reduce)": { "& *, & > *": { animation: "none !important" } },
  },
});
