import {
  For,
  JSX,
  Show,
  createEffect,
  createResource,
  createSignal,
  on,
  onCleanup,
} from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  NameStyle,
  Quest,
  ShopBundle,
  ShopItem,
  ShopProfile,
  claimQuest,
  fetchQuests,
  fetchShop,
  refreshFrames,
  refreshNames,
  setLocalFrame,
  setLocalPlate,
  refreshNameplates,
  setLocalProfileFrame,
  refreshProfileFrames,
  refreshProfileEffects,
  profileEffectOf,
  profileFrameOf,
  setLocalNameStyle,
  shopBuy,
  shopCheckin,
  shopEquip,
  shopNameColor,
} from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Avatar, Header, StyledName, Tooltip, main } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { GangCoin as Coin } from "@revolt/app/interface/GangCoin";
import { CoinsBanner, SHOP_HERO } from "@revolt/app/interface/ShopArt";
import { useNavigate, useParams, useSearchParams } from "@revolt/routing";

import { HeaderIcon } from "./common/CommonHeader";
import { tilt } from "./GenesisShowcase";
import { ShopHero } from "./ShopHero";
import { BundlePage, BundleSection, ProfileShowcase, bundleItems, bundlePrice } from "./ShopBundles";
import { CountryBand, PlatePreview } from "./ShopNameplates";
import { VibeEmojis, VibeText } from "@revolt/app/interface/vibes/VibeEmojis";
import { fetchMyVibe, rememberVibe, saveVibe } from "@revolt/common/lib/vibes";

type Tab = "all" | "frames" | "plates" | "names" | "vibes" | "quests" | "challenges" | "earn";
const TABS: Tab[] = ["all", "frames", "names", "vibes", "quests", "challenges", "earn"];

/**
 * Smoothly count to a number
 */
function CountUp(props: { value: number }) {
  const [shown, setShown] = createSignal(props.value);
  let raf = 0;
  createEffect(
    on(
      () => props.value,
      (to) => {
        cancelAnimationFrame(raf);
        const from = shown();
        const start = performance.now();
        const step = (now: number) => {
          const k = Math.min(1, (now - start) / 650);
          const eased = 1 - Math.pow(1 - k, 3);
          setShown(Math.round(from + (to - from) * eased));
          if (k < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      },
      { defer: true },
    ),
  );
  onCleanup(() => cancelAnimationFrame(raf));
  return <>{shown().toLocaleString()}</>;
}

/**
 * Gang Shop: spend Gang Coins on frames and name styles
 */
export function Shop() {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const { openModal } = useModals();
  const navigate = useNavigate();
  const token = () => state.auth.getSession()?.token;
  const [myVibe, { refetch: refetchVibe }] = createResource(() => fetchMyVibe(token()).catch(() => null));
  /** The pack your current vibe came from (same animation and text) */
  const vibeFromPack = (item: ShopItem) =>
    myVibe()?.vibe?.animation === item.style && myVibe()?.vibe?.text === item.preset?.text;
  async function useVibePack(item: ShopItem | null) {
    setBusy(item?.id ?? "vibe-reset");
    try {
      const vibe = item
        ? { emojis: item.preset?.emojis ?? [], animation: item.style ?? "none", text: item.preset?.text ?? "is typing…" }
        : null;
      const saved = await saveVibe(token(), vibe);
      rememberVibe(client().user!.id, saved);
      await refetchVibe();
      say(item ? t`Your typing vibe is now ${item.name}` : t`Typing vibe removed`);
    } catch (e) {
      say((e as Error).message, true);
    } finally {
      setBusy(undefined);
    }
  }

  const [params] = useSearchParams();
  // /shop/<bundle> opens that set's page
  const route = useParams<{ bundle?: string }>();
  const openBundle = () => (route.bundle ? profile()?.bundles?.find((b) => b.id === route.bundle) : undefined);
  const [tab, setTab] = createSignal<Tab>(
    TABS.includes(params.tab as Tab) ? (params.tab as Tab) : "all",
  );
  // the user menu links here with ?tab=, also while the shop is already open
  createEffect(on(() => params.tab, (next) => TABS.includes(next as Tab) && setTab(next as Tab), { defer: true }));
  const [busy, setBusy] = createSignal<string>();
  const [flash, setFlash] = createSignal<string>();
  const [toast, setToast] = createSignal<{ text: string; error?: boolean; key: number }>();
  const [cart, setCart] = createSignal<ShopItem[]>([]);
  const [cartOpen, setCartOpen] = createSignal(false);
  const [cartBusy, setCartBusy] = createSignal(false);
  const [cartDone, setCartDone] = createSignal(false);
  const [sortOpen, setSortOpen] = createSignal(false);

  const SORT_OPTIONS: { id: "featured" | "low" | "high"; label: () => string }[] = [
    { id: "featured", label: () => t`Featured` },
    { id: "low", label: () => t`Price: low to high` },
    { id: "high", label: () => t`Price: high to low` },
  ];

  const inCart = (id: string) => cart().some((i) => i.id === id);
  const toggleCart = (item: ShopItem) => {
    setCart((prev) =>
      prev.some((i) => i.id === item.id) ? prev.filter((i) => i.id !== item.id) : [...prev, item],
    );
  };
  const cartTotal = () => cart().reduce((sum, item) => sum + priceOf(item), 0);

  async function checkoutCart() {
    const items = cart();
    if (!items.length || cartBusy()) return;
    if (cartTotal() > (profile()?.balance ?? 0)) return buyCoins();
    setCartBusy(true);
    let bought = 0;
    try {
      for (const item of items) {
        const next = await shopBuy(token(), item.id);
        mutate(next);
        bought++;
      }
      setCart([]);
      setCartDone(true);
      refreshFrames();
      refreshNameplates();
      refreshProfileFrames();
      refreshProfileEffects();
      refreshNames();
    } catch (e) {
      if (bought > 0) setCart((prev) => prev.slice(bought));
      say((e as Error).message, true);
    } finally {
      setCartBusy(false);
    }
  }
  const [profile, { mutate, refetch }] = createResource(() => fetchShop(token()));
  const cartKey = () => "gangio:shop-cart:" + client().user?.id;
  let restored = false;
  createEffect(() => {
    const p = profile();
    if (!p || !client().user || restored) return;
    restored = true;
    try {
      const ids = new Set(JSON.parse(sessionStorage.getItem(cartKey()) || "[]"));
      setCart(p.items.filter(i => ids.has(i.id) && !p.owned.includes(i.id)));
    } catch { /* Storage is optional */ }
  });
  createEffect(() => {
    const items = cart();
    if (!restored || !client().user) return;
    try { sessionStorage.setItem(cartKey(), JSON.stringify(items.map(i => i.id))); } catch {}
  });
  const [quests, { mutate: setQuests, refetch: refetchQuests }] = createResource(() =>
    fetchQuests(token()).catch(() => [] as Quest[]),
  );
  const [now, setNow] = createSignal(Date.now());
  const clock = setInterval(() => setNow(Date.now()), 30_000);
  onCleanup(() => clearInterval(clock));

  const questText = (q: Quest) => {
    const goal = q.goal;
    return (
      {
        msgs20: t`Send ${goal} messages`,
        channels3: t`Chat in ${goal} different channels`,
        voice30: t`Spend ${goal} minutes in voice`,
        stream15: t`Stream your screen for ${goal} minutes`,
        friends3: t`Hang out in voice with ${goal} different friends`,
        checkin5: t`Check in on ${goal} days this week`,
      } as Record<string, string>
    )[q.id] ?? q.id;
  };
  const questIcon = (id: string) =>
    ({ msgs20: "chat", channels3: "forum", voice30: "headset_mic", stream15: "screen_share", friends3: "group", checkin5: "event_available" })[id] ?? "flag";
  const resetsIn = (endsAt: number) => {
    const mins = Math.max(0, Math.round((endsAt - now()) / 60000));
    const days = Math.floor(mins / 1440);
    const hours = Math.floor((mins % 1440) / 60);
    const minutes = mins % 60;
    if (days) return t`Resets in ${days}d ${hours}h`;
    if (hours) return t`Resets in ${hours}h ${minutes}m`;
    return t`Resets in ${minutes}m`;
  };

  async function claim(q: Quest) {
    setBusy("q:" + q.id);
    try {
      const next = await claimQuest(token(), q.id);
      mutate(next);
      setQuests(next.quests);
      const coins = next.coins;
      say(t`Quest complete! +${coins} Gang Coins`);
    } catch (e) {
      say((e as Error).message, true);
    } finally {
      setBusy(undefined);
    }
  }

  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  function say(text: string, error = false) {
    setToast({ text, error, key: Date.now() });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => setToast(undefined), 3000);
  }

  /** Turn equipped item ids into a renderable style */
  const nameStyleOf = (p: ShopProfile, patch: NameStyle = {}): NameStyle => {
    const styleOf = (id: string | null) =>
      (p.items.find((i) => i.id === id)?.style ?? null) as never;
    return {
      effect: styleOf(p.name_style.effect),
      font: styleOf(p.name_style.font),
      color: p.name_style.color,
      ...patch,
    };
  };

  async function run(key: string, fn: () => Promise<ShopProfile>, ok?: (p: ShopProfile) => string) {
    setBusy(key);
    try {
      const next = await fn();
      mutate(next);
      const me = client().user?.id;
      if (me) {
        const item = next.items.find((i) => i.id === next.equipped);
        setLocalFrame(me, item?.image ?? undefined);
        setLocalPlate(me, next.items.find((i) => i.id === next.equipped_nameplate)?.image ?? undefined);
        setLocalProfileFrame(me, profileFrameOf(next.items.find((i) => i.id === next.equipped_profile_frame)));
        setLocalNameStyle(me, nameStyleOf(next));
      }
      refreshFrames();
      refreshNameplates();
      refreshProfileFrames();
      refreshProfileEffects();
      refreshNames();
      setFlash(key);
      setTimeout(() => setFlash(undefined), 700);
      if (next.challenge_bonus) {
        const bonus = next.challenge_bonus.toLocaleString();
        say(t`Challenge complete! +${bonus} Gang Coins for your first purchase.`);
      } else if (ok) say(ok(next));
    } catch (e) {
      say((e as Error).message, true);
    } finally {
      setBusy(undefined);
    }
  }

  /** Buying always goes through the checkout, so nobody buys by accident */
  /** What you pay: Genesis members get the discount */
  const priceOf = (item: ShopItem) =>
    Math.round(item.price * (1 - (profile()?.genesis_discount ?? 0)));
  function buyCoins() {
    navigate("/gang-coins/buy");
  }
  const checkout = (item: ShopItem) =>
    priceOf(item) > (profile()?.balance ?? 0) ? buyCoins() :
    openModal({
      type: "shop_checkout",
      item: { ...item, price: priceOf(item) },
      balance: profile()?.balance ?? 0,
      onDone: (next) => run(item.id, async () => next),
    });
  const buyBundle = (b: ShopBundle) => {
    const p = profile();
    if (!p) return;
    if (bundlePrice(p, b) > p.balance) return buyCoins();
    const items = bundleItems(p, b);
    const face = items.find((i) => i.type === "frame") ?? items[0];
    openModal({
      type: "shop_checkout",
      item: { ...face, id: b.id, name: b.name, price: bundlePrice(p, b), rarity: face.rarity === "mythic" ? "mythic" : "legendary" },
      bundle: b,
      balance: p.balance,
      onDone: (next) => run("bundle:" + b.id, async () => next),
    });
  };
  const giftBundle = (b: ShopBundle) => {
    const p = profile();
    if (!p) return;
    const items = bundleItems(p, b);
    const face = items.find((i) => i.type === "frame") ?? items[0];
    openModal({
      type: "shop_gift",
      item: { ...face, id: b.id, name: b.name, price: b.price, rarity: face.rarity === "mythic" ? "mythic" : "legendary" },
      bundle: b,
      balance: p.balance,
      onSent: () => refetch(),
    });
  };
  const details = (item: ShopItem) => {
    const p = profile();
    if (!p) return;
    openModal({
      type: "shop_item",
      item,
      profile: p,
      onBought: (next) => run(item.id, async () => next),
      onGifted: () => refetch(),
    });
  };

  const myName = () => client().user?.displayName ?? client().user?.username ?? "gangio";
  const [show, setShow] = createSignal<"all" | "new" | "owned">("all");
  const [sort, setSort] = createSignal<"featured" | "low" | "high" | "rarity">("featured");
  const RANK = { common: 0, rare: 1, epic: 2, legendary: 3, mythic: 4 } as const;
  const ofType = (p: ShopProfile, type: ShopItem["type"]) => {
    const list = p.items.filter(
      (i) =>
        i.type === type &&
        (show() === "all" || (show() === "owned") === p.owned.includes(i.id)),
    );
    switch (sort()) {
      case "low":
        return list.sort((a, b) => a.price - b.price);
      case "high":
        return list.sort((a, b) => b.price - a.price);
      case "rarity":
        return list.sort((a, b) => RANK[b.rarity] - RANK[a.rarity] || b.price - a.price);
      default:
        return list;
    }
  };
  /** Four frames sold on their own for the nth gap between bundles, cheapest first */
  const framesBetween = (p: ShopProfile, n: number) =>
    p.items
      .filter((i) => i.type === "frame" && !i.collection)
      .sort((a, b) => a.price - b.price)
      .slice(n * 4, n * 4 + 4);
  const rarityLabel = (r: ShopItem["rarity"]) => {
    switch (r) {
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
  };
  const equippedText = (name: string) => t`${name} equipped!`;
  const boughtText = (name: string) => t`You got ${name}! It's on your avatar now.`;
  const boughtNameText = (name: string) => t`You got ${name}! It's on your name now.`;
  const streakText = (p: ShopProfile) => {
    const streak = p.streak;
    return t`${streak} day streak`;
  };
  const claimText = (p: ShopProfile) => {
    const next = p.next_checkin;
    return t`Claim +${next}`;
  };
  const checkinDone = (p: ShopProfile) => {
    const coins = p.coins ?? 0;
    return t`+${coins} Gang Coins! See you tomorrow.`;
  };

  const milestoneLabel = (key: string) =>
    (
      {
        avatar: t`Set a profile picture`,
        bio: t`Write a bio`,
        spotify: t`Connect Spotify`,
        steam: t`Connect Steam`,
        first_server: t`Create your first server`,
        official: t`Join the Gangio Official Server`,
        first1k: t`First 1K users welcome bonus`,
        first_purchase: t`Buy your first shop item`,
      } as Record<string, string>
    )[key] ?? key;

  const milestoneIcon = (key: string) =>
    (
      {
        avatar: "add_a_photo",
        bio: "edit_note",
        spotify: "music_note",
        steam: "sports_esports",
        first_server: "add_circle",
        official: "verified",
        first1k: "celebration",
        first_purchase: "shopping_bag",
      } as Record<string, string>
    )[key] ?? "flag";

  /** Where to go to finish a challenge (none for ones you can't act on) */
  const milestoneAction = (key: string): (() => void) | undefined => {
    const settings = (page: string) => () => openModal({ type: "settings", config: "user", context: { page } });
    return (
      {
        avatar: settings("profile"),
        bio: settings("profile"),
        spotify: settings("integrations"),
        steam: settings("integrations"),
        first_server: () => openModal({ type: "create_server", client: client() }),
        official: () => navigate("/invite/Testers"),
        first_purchase: () => setTab("frames"),
      } as Record<string, () => void>
    )[key];
  };

  /** Shop card: big preview, name and price, then Purchase and Gift */
  function ItemCard(props: {
    p: ShopProfile;
    item: ShopItem;
    index: number;
    equipped: boolean;
    preview: JSX.Element;
    onBuy: () => void;
    onEquip: () => void;
    onRemove: () => void;
    wide?: boolean;
  }) {
    const owned = () => props.p.owned.includes(props.item.id);
    const missing = () => priceOf(props.item) - props.p.balance;
    const discounted = () => priceOf(props.item) < props.item.price;
    return (
      <Card
        data-card=""
        ref={tilt}
        data-tilt="6"
        class={glow({ r: props.item.rarity })}
        data-equipped={props.equipped ? "" : undefined}
        data-flash={flash() === props.item.id ? "" : undefined}
        data-wide={props.wide ? "" : undefined}
        style={{ "animation-delay": `${Math.min(props.index, 12) * 35}ms` }}
      >
        <button class="stage" onClick={() => details(props.item)} aria-label={props.item.name}>
          <span class="art">{props.preview}</span>
          <Show when={owned()}>
            <span class="chip">
              <Show when={props.equipped} fallback={<Trans>Owned</Trans>}>
                <Symbol size={13} fill>check_circle</Symbol>
                <Trans>Wearing</Trans>
              </Show>
            </span>
          </Show>
        </button>
        <div class="body">
          <span class="name">{props.item.name}</span>
          <span class="price">
            <Show
              when={!owned()}
              fallback={
                <span class="state">
                  <Trans>In your collection</Trans>
                </span>
              }
            >
              <Coin size={15} />
              {priceOf(props.item).toLocaleString()}
              <Show when={discounted()}>
                <s>{props.item.price.toLocaleString()}</s>
                <span class="off">-10%</span>
              </Show>
            </Show>
          </span>
          <div class="buttons">
            <Show
              when={owned()}
              fallback={
                <>
                  <Action
                    data-kind="buy"
                    disabled={busy() === props.item.id}
                    onClick={props.onBuy}
                  >
                    <Show when={missing() > 0} fallback={<Trans>Purchase</Trans>}>
                      <Trans>Buy Gang Coins</Trans>
                    </Show>
                  </Action>
                  <Tooltip
                    content={() => (inCart(props.item.id) ? t`Remove from cart` : t`Add to cart`)}
                    placement="top"
                    aria={inCart(props.item.id) ? t`Remove from cart` : t`Add to cart`}
                  >
                    <IconBtn
                      type="button"
                      data-on={inCart(props.item.id) ? "" : undefined}
                      aria-label={inCart(props.item.id) ? t`Remove from cart` : t`Add to cart`}
                      onClick={() => toggleCart(props.item)}
                    >
                      <Symbol size={17}>
                        {inCart(props.item.id) ? "shopping_cart_checkout" : "add_shopping_cart"}
                      </Symbol>
                    </IconBtn>
                  </Tooltip>
                </>
              }
            >
              <Show
                when={props.equipped}
                fallback={
                  <Action data-kind="equip" disabled={busy() === props.item.id} onClick={props.onEquip}>
                    <Trans>Equip</Trans>
                  </Action>
                }
              >
                <Action data-kind="remove" disabled={busy() === props.item.id} onClick={props.onRemove}>
                  <Trans>Remove</Trans>
                </Action>
              </Show>
            </Show>
            <Tooltip content={() => t`Gift`} placement="top" aria={t`Gift`}>
              <Gift
                aria-label={t`Gift`}
                onClick={() =>
                  openModal({
                    type: "shop_gift",
                    item: props.item,
                    balance: props.p.balance,
                    onSent: () => refetch(),
                  })
                }
              >
                <Symbol size={17}>redeem</Symbol>
              </Gift>
            </Tooltip>
          </div>
        </div>
      </Card>
    );
  }

  /** Preview and actions for any item, so the All tab can mix types */
  function AnyCard(props: { p: ShopProfile; item: ShopItem; index: number; wide?: boolean }) {
    const item = props.item;
    const preview = () => {
      switch (item.type) {
        case "frame":
          return (
            <Avatar
              size={104}
              src={client().user?.animatedAvatarURL}
              fallback={client().user?.displayName}
              frame={item.image ?? undefined}
            />
          );
        case "name_effect":
          return (
            <span class="nameprev">
              <StyledName style={nameStyleOf(props.p, { effect: item.style as never })}>{myName()}</StyledName>
            </span>
          );
        case "name_font":
          return (
            <span class="nameprev">
              <StyledName style={nameStyleOf(props.p, { font: item.style as never })}>{myName()}</StyledName>
            </span>
          );
        case "nameplate":
          return <PlatePreview src={item.image ?? undefined} name={myName()} />;
        case "profile_frame":
          return (
            <span style={{ display: "grid", "place-items": "center", width: "100%" }}>
              <ProfileShowcase profileFrame={profileFrameOf(item)} scale={0.66} />
            </span>
          );
        case "profile_effect":
          return (
            <span style={{ display: "grid", "place-items": "center", width: "100%" }}>
              <ProfileShowcase effect={profileEffectOf(item)} scale={0.66} />
            </span>
          );
        case "vibe":
          return (
            <span style={{ display: "flex", "flex-direction": "column", "align-items": "center", gap: "10px" }}>
              <VibeEmojis
                vibe={{ emojis: item.preset?.emojis ?? [], animation: item.style ?? "none", text: "" }}
                size={34}
                style={{ gap: "10px" }}
              />
              <span style={{ "font-size": "13px", "font-weight": 600, color: "var(--md-sys-color-on-surface-variant)" }}>
                <VibeText vibe={{ emojis: [], animation: item.style ?? "none", text: item.preset?.text ?? "" }} />
              </span>
            </span>
          );
        default:
          return (
            <span class="nameprev">
              <StyledName style={nameStyleOf(props.p, { color: props.p.name_style.color ?? "#ff2d55" })}>{myName()}</StyledName>
            </span>
          );
      }
    };
    const equipped = () =>
      item.type === "frame"
        ? props.p.equipped === item.id
        : item.type === "name_effect"
          ? props.p.name_style.effect === item.id
          : item.type === "name_font"
            ? props.p.name_style.font === item.id
            : item.type === "vibe"
              ? vibeFromPack(item)
              : item.type === "nameplate"
                ? props.p.equipped_nameplate === item.id
                : item.type === "profile_frame"
                  ? props.p.equipped_profile_frame === item.id
                  : item.type === "profile_effect"
                    ? props.p.equipped_profile_effect === item.id
                    : false;
    const equip = () =>
      item.type === "vibe"
        ? void useVibePack(item)
        : run(item.id, () => shopEquip(token(), item.id), () => equippedText(item.name));
    const remove = () =>
      item.type === "vibe"
        ? void useVibePack(null)
        : run(
            item.id,
            () => (item.type === "frame" ? shopEquip(token(), null) : shopEquip(token(), null, item.type as never)),
            () => t`Removed`,
          );
    return (
      <ItemCard
        p={props.p}
        item={item}
        index={props.index}
        wide={props.wide}
        equipped={equipped()}
        preview={preview()}
        onBuy={() => checkout(item)}
        onEquip={equip}
        onRemove={remove}
      />
    );
  }

  // sliding tab indicator
  const tabRefs: Partial<Record<Tab, HTMLButtonElement>> = {};
  const [indicator, setIndicator] = createSignal({ left: 0, width: 0 });
  createEffect(() => {
    const el = tabRefs[tab()];
    if (el) setIndicator({ left: el.offsetLeft, width: el.offsetWidth });
  });

  let colorTimer: ReturnType<typeof setTimeout> | undefined;
  const [draftColor, setDraftColor] = createSignal<string>();

  const selectTab = (next: Tab) => {
    setTab(next);
    if (next === "quests") refetchQuests();
    if (openBundle()) navigate("/shop");
  };

  return (
    <Base>
      <Header placement="primary">
        <HeaderIcon>
          <Symbol>storefront</Symbol>
        </HeaderIcon>
        <Trans>Gang Shop</Trans>
        <HeaderBar>
          <nav class="tabs">
            <span class="ind" style={{ left: `${indicator().left}px`, width: `${indicator().width}px` }} />
            <button ref={(el) => (tabRefs.all = el)} data-active={!openBundle() && tab() === "all" ? "" : undefined} onClick={() => selectTab("all")}>
              <Trans>All</Trans>
            </button>
            <button ref={(el) => (tabRefs.frames = el)} data-active={!openBundle() && tab() === "frames" ? "" : undefined} onClick={() => selectTab("frames")}>
              <Trans>Frames</Trans>
            </button>
            <button ref={(el) => (tabRefs.plates = el)} data-active={!openBundle() && tab() === "plates" ? "" : undefined} onClick={() => selectTab("plates")}>
              <Trans>Nameplates</Trans>
            </button>
            <button ref={(el) => (tabRefs.names = el)} data-active={!openBundle() && tab() === "names" ? "" : undefined} onClick={() => selectTab("names")}>
              <Trans>Name styles</Trans>
            </button>
            <button ref={(el) => (tabRefs.vibes = el)} data-active={!openBundle() && tab() === "vibes" ? "" : undefined} onClick={() => selectTab("vibes")}>
              <Trans>Typing Vibes</Trans>
            </button>
            <span class="sep" />
            <button ref={(el) => (tabRefs.quests = el)} data-active={!openBundle() && tab() === "quests" ? "" : undefined} onClick={() => selectTab("quests")}>
              <Trans>Quests</Trans>
              <Show when={quests()?.some((q) => q.done && !q.claimed)}>
                <i class="dot" />
              </Show>
            </button>
            <button ref={(el) => (tabRefs.challenges = el)} data-active={!openBundle() && tab() === "challenges" ? "" : undefined} onClick={() => selectTab("challenges")}>
              <Trans>Challenges</Trans>
            </button>
            <button ref={(el) => (tabRefs.earn = el)} data-active={!openBundle() && tab() === "earn" ? "" : undefined} onClick={() => selectTab("earn")}>
              <Trans>Earn coins</Trans>
            </button>
          </nav>
          <div class="right">
            <Show when={profile()}>
              {(p) => (
                <Tooltip content={() => t`Buy Gang Coins`} placement="bottom" aria={t`Buy Gang Coins`}>
                  <button type="button" class="wallet" onClick={buyCoins} aria-label={t`Buy Gang Coins`}>
                    <Coin size={16} />
                    <CountUp value={p().balance} />
                  </button>
                </Tooltip>
              )}
            </Show>
            <Tooltip content={() => t`Cart`} placement="bottom" aria={t`Cart`}>
              <button
                class="ghost"
                type="button"
                onClick={() => {
                  setCartDone(false);
                  setCartOpen(true);
                }}
              >
                <Symbol size={16}>shopping_cart</Symbol>
                <span><Trans>Cart</Trans></span>
                <Show when={cart().length > 0}>
                  <i class="badge">{cart().length}</i>
                </Show>
              </button>
            </Tooltip>
            <Tooltip content={() => t`Redeem a code`} placement="bottom" aria={t`Redeem a code`}>
              <button class="ghost" type="button" onClick={() => navigate("/genesis")}>
                <Symbol size={16}>confirmation_number</Symbol>
                <span><Trans>Redeem a code</Trans></span>
              </button>
            </Tooltip>
          </div>
        </HeaderBar>
      </Header>

      <main class={main()}>
        <Scroll>

          <Show when={profile()} fallback={<Skeleton />}>
            {(p) => (
              <>
              <Show when={!openBundle()}>
                <ShopHero
                  balance={<CountUp value={p().balance} />}
                  genesis={!!p().genesis_discount}
                  actions={<button class="cta" onClick={buyCoins}><Trans>Buy Gang Coins</Trans></button>}
                  onGenesis={() => navigate("/genesis")}
                />
              </Show>
              <Inner>
              <Show
                when={openBundle()}
                keyed
                fallback={
                <>

                {/* daily check-in, only while there's something to claim */}
                <Show when={p().can_checkin}>
                  <CheckinStrip>
                    <span class="flame">
                      <Symbol size={20} fill>local_fire_department</Symbol>
                    </span>
                    <div class="txt">
                      <strong>
                        <Trans>Your daily coins are ready</Trans>
                      </strong>
                      <span>{streakText(p())}</span>
                    </div>
                    <button disabled={busy() === "checkin"} onClick={() => run("checkin", () => shopCheckin(token()), checkinDone)}>
                      {claimText(p())}
                    </button>
                  </CheckinStrip>
                </Show>

                {/* All: bundles, the featured collection, Genesis, then every category */}
                <Show when={tab() === "all"}>
                  {(() => {
                    const sections = () =>
                      [
                        { tab: "frames" as Tab, title: t`Avatar frames`, items: ofType(p(), "frame") },
                        {
                          tab: "names" as Tab,
                          title: t`Name styles`,
                          items: [...ofType(p(), "name_effect"), ...ofType(p(), "name_font")],
                        },
                        { tab: "vibes" as Tab, title: t`Typing Vibes`, items: ofType(p(), "vibe") },
                      ].filter((x) => x.items.length);
                    return (
                      <>


                        <For each={p().bundles ?? []}>
                          {(b, n) => (
                            <>
                              <BundleSection p={p()} bundle={b} onOpen={() => navigate(`/shop/${b.id}`)} onBuy={() => buyBundle(b)} onGift={() => giftBundle(b)}>
                                <For each={bundleItems(p(), b)}>{(item, i) => <AnyCard p={p()} item={item} index={i()} />}</For>
                              </BundleSection>
                              {/* a row of single frames after every second set */}
                              <Show when={n() % 2 === 1 && framesBetween(p(), (n() - 1) / 2).length}>
                                <section>
                                  <SectionHead>
                                    <h2>{t`Avatar frames`}</h2>
                                    <button onClick={() => setTab("frames")}>
                                      <Trans>See all</Trans>
                                      <Symbol size={18}>chevron_right</Symbol>
                                    </button>
                                  </SectionHead>
                                  <Grid>
                                    <For each={framesBetween(p(), (n() - 1) / 2)}>
                                      {(item, i) => <AnyCard p={p()} item={item} index={i()} />}
                                    </For>
                                  </Grid>
                                </section>
                              </Show>
                            </>
                          )}
                        </For>

                        <Show when={p().items.some((i) => i.collection === "countries")}>
                          <CountryBand
                            items={p().items.filter((i) => i.collection === "countries")}
                            owned={p().owned}
                            onSeeAll={() => setTab("plates")}
                          >
                            {(item, i) => <AnyCard p={p()} item={item} index={i} />}
                          </CountryBand>
                        </Show>

                        <Show
                          when={p().genesis_discount}
                          fallback={
                          <GenesisStrip>
                            <div class="art">
                              <img src="/assets/badges/genesis-tier-1.svg" alt="" />
                            </div>
                            <div class="txt">
                              <h3>Genesis</h3>
                              <p>
                                <Trans>
                                  10% off everything here, 1,000 Gang Coins every month, 2 server boosts and a badge. First
                                  month free.
                                </Trans>
                              </p>
                            </div>
                            <div class="cta">
                              <strong>
                                <Trans>$3.99 / month</Trans>
                              </strong>
                              <div class="btns">
                                <button class="buy" onClick={() => navigate("/genesis")}>
                                  <Trans>Get Genesis</Trans>
                                </button>
                                <button class="gift" onClick={() => navigate("/genesis")}>
                                  <Symbol size={17}>redeem</Symbol>
                                  <Trans>Gift</Trans>
                                </button>
                              </div>
                            </div>
                          </GenesisStrip>
                          }
                        >
                          <GenesisStrip data-member="">
                            <div class="art">
                              <img src="/assets/badges/genesis-tier-1.svg" alt="" />
                            </div>
                            <div class="txt">
                              <h3>
                                <Trans>Genesis is on</Trans>
                              </h3>
                              <p>
                                <Trans>
                                  10% off is already taken off every price in the shop, and your monthly coins keep
                                  coming.
                                </Trans>
                              </p>
                            </div>
                            <div class="cta">
                              <span class="on">
                                <i />
                                <Trans>10% off applied</Trans>
                              </span>
                              <div class="btns">
                                <button class="gift" onClick={() => navigate("/genesis")}>
                                  <Trans>Your membership</Trans>
                                </button>
                              </div>
                            </div>
                          </GenesisStrip>
                        </Show>

                        <For each={sections()}>
                          {(sec) => (
                            <section>
                              <SectionHead>
                                <h2>{sec.title}</h2>
                                <button onClick={() => setTab(sec.tab)}>
                                  <Trans>See all</Trans>
                                  <Symbol size={18}>chevron_right</Symbol>
                                </button>
                              </SectionHead>
                              <Grid>
                                <For each={sec.items.slice(0, 8)}>
                                  {(item, i) => <AnyCard p={p()} item={item} index={i()} />}
                                </For>
                              </Grid>
                            </section>
                          )}
                        </For>
                      </>
                    );
                  })()}
                </Show>

                {/* filter and sort for the item tabs */}
                <Show when={tab() === "frames" || tab() === "plates" || tab() === "names" || tab() === "vibes"}>
                  <Toolbar>
                    <div class="chips">
                      <button data-on={show() === "all" ? "" : undefined} onClick={() => setShow("all")}>
                        <Trans>All</Trans>
                      </button>
                      <button data-on={show() === "new" ? "" : undefined} onClick={() => setShow("new")}>
                        <Trans>Not owned</Trans>
                      </button>
                      <button data-on={show() === "owned" ? "" : undefined} onClick={() => setShow("owned")}>
                        <Trans>Owned</Trans>
                      </button>
                    </div>
                    <Show when={p().genesis_discount}>
                      <span class="deal">
                        <img src="/assets/badges/genesis-tier-1.svg" alt="" />
                        <Trans>Genesis: 10% off everything</Trans>
                      </span>
                    </Show>
                    <div class="sort-wrap">
                      <button
                        type="button"
                        class="sort-btn"
                        aria-expanded={sortOpen()}
                        onClick={() => setSortOpen((v) => !v)}
                      >
                        <Symbol size={17}>swap_vert</Symbol>
                        <span>{(SORT_OPTIONS.find((o) => o.id === sort()) ?? SORT_OPTIONS[0]).label()}</span>
                        <Symbol size={17}>expand_more</Symbol>
                      </button>
                      <Show when={sortOpen()}>
                        <div class="sort-menu" role="listbox">
                          <For each={SORT_OPTIONS}>
                            {(opt) => (
                              <button
                                type="button"
                                role="option"
                                aria-selected={sort() === opt.id}
                                data-on={sort() === opt.id ? "" : undefined}
                                onClick={() => {
                                  setSort(opt.id);
                                  setSortOpen(false);
                                }}
                              >
                                <span>{opt.label()}</span>
                                <Show when={sort() === opt.id}>
                                  <Symbol size={16}>check</Symbol>
                                </Show>
                              </button>
                            )}
                          </For>
                        </div>
                      </Show>
                    </div>
                  </Toolbar>
                </Show>

                {/* Frames */}
                <Show when={tab() === "frames"}>
                  {(() => {
                    const frameCard = (item: ShopItem, i: number) => (
                        <ItemCard
                          p={p()}
                          item={item}
                          index={i}
                          equipped={p().equipped === item.id}
                          preview={
                            <Avatar
                              size={104}
                              src={client().user?.animatedAvatarURL}
                              fallback={client().user?.displayName}
                              frame={item.image ?? undefined}
                            />
                          }
                          onBuy={() => checkout(item)}
                          onEquip={() => run(item.id, () => shopEquip(token(), item.id), () => equippedText(item.name))}
                          onRemove={() => run(item.id, () => shopEquip(token(), null), () => t`Frame removed`)}
                        />
                    );
                    return (
                      <>
                        <Grid>
                          <For each={ofType(p(), "frame")}>{(item, i) => frameCard(item, i())}</For>
                        </Grid>
                      </>
                    );
                  })()}
                </Show>

                <Show when={tab() === "frames"}>
                  <Show when={ofType(p(), "profile_frame").length}>
                    <h3><Trans>Profile frames</Trans></h3>
                    <Grid><For each={ofType(p(), "profile_frame")}>{(item,i) => <AnyCard p={p()} item={item} index={i()} />}</For></Grid>
                  </Show>
                  <Show when={ofType(p(), "profile_effect").length}>
                    <h3><Trans>Profile effects</Trans></h3>
                    <Grid><For each={ofType(p(), "profile_effect")}>{(item,i) => <AnyCard p={p()} item={item} index={i()} />}</For></Grid>
                  </Show>
                </Show>

                {/* Nameplates */}
                <Show when={tab() === "plates"}>
                  <Footnote>
                    <Trans>Nameplates play behind your name in the member list and on your user bar.</Trans>
                  </Footnote>
                  <Grid>
                    <For each={ofType(p(), "nameplate")}>{(item, i) => <AnyCard p={p()} item={item} index={i()} />}</For>
                  </Grid>
                </Show>

                {/* Typing Vibe packs */}
                <Show when={tab() === "vibes"}>
                  <Footnote>
                    <Trans>
                      Each pack sets three emojis, a text and an animation people see while you type. Fine-tune it any
                      time in Settings, Typing Vibe.
                    </Trans>
                  </Footnote>
                  <Grid>
                    <For each={ofType(p(), "vibe")}>
                      {(item, i) => (
                        <ItemCard
                          p={p()}
                          item={item}
                          index={i()}
                          equipped={vibeFromPack(item)}
                          preview={
                            <span style={{ display: "flex", "flex-direction": "column", "align-items": "center", gap: "10px" }}>
                              <VibeEmojis
                                vibe={{ emojis: item.preset?.emojis ?? [], animation: item.style ?? "none", text: "" }}
                                size={34}
                                style={{ gap: "10px" }}
                              />
                              <span style={{ "font-size": "12.5px", "font-weight": 600, color: "var(--md-sys-color-on-surface-variant)" }}>
                                <VibeText vibe={{ emojis: [], animation: item.style ?? "none", text: item.preset?.text ?? "" }} />
                              </span>
                            </span>
                          }
                          onBuy={() => checkout(item)}
                          onEquip={() => void useVibePack(item)}
                          onRemove={() => void useVibePack(null)}
                        />
                      )}
                    </For>
                  </Grid>
                </Show>

                {/* Name styles */}
                <Show when={tab() === "names"}>
                  <NamePreview>
                    <span class="lbl"><Trans>How your name looks</Trans></span>
                    <span class="name">
                      <StyledName style={nameStyleOf(p(), draftColor() ? { color: draftColor() } : {})}>{myName()}</StyledName>
                    </span>
                  </NamePreview>

                  <SubTitle><Trans>Effects</Trans></SubTitle>
                  <Grid>
                    <For each={ofType(p(), "name_effect")}>
                      {(item, i) => (
                        <ItemCard
                          p={p()}
                          item={item}
                          index={i()}
                          equipped={p().name_style.effect === item.id}
                          preview={<span class="nameprev"><StyledName style={nameStyleOf(p(), { effect: item.style as never })}>{myName()}</StyledName></span>}
                          onBuy={() => checkout(item)}
                          onEquip={() => run(item.id, () => shopEquip(token(), item.id), () => equippedText(item.name))}
                          onRemove={() => run(item.id, () => shopEquip(token(), null, "name_effect"), () => t`Name style removed`)}
                        />
                      )}
                    </For>
                  </Grid>

                  <SubTitle><Trans>Fonts</Trans></SubTitle>
                  <Grid>
                    <For each={ofType(p(), "name_font")}>
                      {(item, i) => (
                        <ItemCard
                          p={p()}
                          item={item}
                          index={i()}
                          equipped={p().name_style.font === item.id}
                          preview={<span class="nameprev"><StyledName style={nameStyleOf(p(), { font: item.style as never })}>{myName()}</StyledName></span>}
                          onBuy={() => checkout(item)}
                          onEquip={() => run(item.id, () => shopEquip(token(), item.id), () => equippedText(item.name))}
                          onRemove={() => run(item.id, () => shopEquip(token(), null, "name_font"), () => t`Name style removed`)}
                        />
                      )}
                    </For>
                  </Grid>

                  <Show when={ofType(p(), "name_color")[0]}>
                    {(item) => (
                      <>
                        <SubTitle><Trans>Colour</Trans></SubTitle>
                        <ColorRow>
                          <span class="swatch" style={{ background: draftColor() ?? p().name_style.color ?? "#ff2d55" }} />
                          <div class="text">
                            <strong>{item().name}</strong>
                            <span><Trans>Pick any colour for Crimson Glow and Neon Pulse, or use it on its own.</Trans></span>
                          </div>
                          <Show
                            when={p().owned.includes(item().id)}
                            fallback={
                              <Action
                                data-kind="buy"
                                disabled={busy() === item().id}
                                onClick={() => checkout(item())}
                              >
                                <Show when={p().balance >= priceOf(item())} fallback={<Trans>Buy Gang Coins</Trans>}><Coin size={14} /> {priceOf(item()).toLocaleString()}</Show>
                              </Action>
                            }
                          >
                            <label class="picker">
                              <Symbol size={18}>palette</Symbol>
                              <input
                                type="color"
                                value={draftColor() ?? p().name_style.color ?? "#ff2d55"}
                                aria-label={t`Name colour`}
                                onInput={(e) => {
                                  const value = e.currentTarget.value;
                                  setDraftColor(value);
                                  const me = client().user?.id;
                                  if (me) setLocalNameStyle(me, nameStyleOf(p(), { color: value }));
                                  clearTimeout(colorTimer);
                                  colorTimer = setTimeout(
                                    () => run("color", () => shopNameColor(token(), value)).then(() => setDraftColor(undefined)),
                                    600,
                                  );
                                }}
                              />
                            </label>
                            <Show when={p().name_style.color}>
                              <Action data-kind="remove" disabled={busy() === "color"} onClick={() => run("color", () => shopNameColor(token(), null), () => t`Colour reset`)}>
                                <Trans>Reset</Trans>
                              </Action>
                            </Show>
                          </Show>
                        </ColorRow>
                      </>
                    )}
                  </Show>
                </Show>

                {/* Quests */}
                <Show when={tab() === "quests"}>
                  <For each={["daily", "weekly"] as const}>
                    {(period) => (
                      <Show when={quests()?.filter((q) => q.period === period)}>
                        {(list) => (
                          <Show when={list().length}>
                            <QuestHead>
                              <SubTitle>{period === "daily" ? <Trans>Daily quests</Trans> : <Trans>Weekly quests</Trans>}</SubTitle>
                              <span>
                                <Symbol size={14}>schedule</Symbol>
                                {resetsIn(list()[0].ends_at)}
                              </span>
                            </QuestHead>
                            <EarnList>
                              <For each={list()}>
                                {(q, i) => (
                                  <EarnRow
                                    data-done={q.claimed ? "" : undefined}
                                    data-ready={q.done && !q.claimed ? "" : undefined}
                                    style={{ "animation-delay": `${i() * 40}ms` }}
                                  >
                                    <span class="ico">
                                      <Symbol size={20} fill={q.claimed}>{q.claimed ? "check_circle" : questIcon(q.id)}</Symbol>
                                    </span>
                                    <div class="txt">
                                      <strong>{questText(q)}</strong>
                                      <Meter>
                                        <i style={{ width: `${Math.min(100, (q.progress / q.goal) * 100)}%` }} />
                                      </Meter>
                                    </div>
                                    <Show
                                      when={q.done && !q.claimed}
                                      fallback={
                                        <span class="val">
                                          <Show when={!q.claimed} fallback={<Trans>Claimed</Trans>}>
                                            {q.progress}/{q.goal}
                                            <span class="reward">
                                              <Coin size={13} /> {q.coins}
                                            </span>
                                          </Show>
                                        </span>
                                      }
                                    >
                                      <ClaimButton disabled={busy() === "q:" + q.id} onClick={() => claim(q)}>
                                        <Coin size={14} /> +{q.coins}
                                      </ClaimButton>
                                    </Show>
                                  </EarnRow>
                                )}
                              </For>
                            </EarnList>
                          </Show>
                        )}
                      </Show>
                    )}
                  </For>
                  <Show when={quests() && !quests()!.length}>
                    <Footnote><Trans>Quests are taking a break. Check back soon!</Trans></Footnote>
                  </Show>
                  <Footnote><Trans>Progress from chatting, voice and streaming is added every few minutes.</Trans></Footnote>
                </Show>

                {/* Challenges */}
                <Show when={tab() === "challenges"}>
                  {(() => {
                    const done = () => p().milestones.filter((m) => m.done).length;
                    const total = () => p().milestones.length;
                    const left = () =>
                      p()
                        .milestones.filter((m) => !m.done)
                        .reduce((n, m) => n + m.coins, 0)
                        .toLocaleString();
                    const sorted = () => [...p().milestones].sort((a, b) => Number(a.done) - Number(b.done));
                    return (
                      <>
                        <QuestHead>
                          <SubTitle>
                            {(() => {
                              const d = done();
                              const n = total();
                              return t`${d} of ${n} done`;
                            })()}
                          </SubTitle>
                          <span>
                            <Coin size={13} />
                            {(() => {
                              const coins = left();
                              return t`${coins} left to earn`;
                            })()}
                          </span>
                        </QuestHead>
                        <Meter style={{ "margin-bottom": "12px" }}>
                          <i style={{ width: `${total() ? (done() / total()) * 100 : 0}%` }} />
                        </Meter>
                        <EarnList>
                          <For each={sorted()}>
                            {(m, i) => {
                              const action = milestoneAction(m.key);
                              return (
                                <EarnRow
                                  data-done={m.done ? "" : undefined}
                                  data-clickable={!m.done && action ? "" : undefined}
                                  style={{ "animation-delay": `${i() * 30}ms` }}
                                  onClick={() => !m.done && action?.()}
                                >
                                  <span class="ico">
                                    <Symbol size={20} fill={m.done}>{m.done ? "check_circle" : milestoneIcon(m.key)}</Symbol>
                                  </span>
                                  <div class="txt">
                                    <strong>{milestoneLabel(m.key)}</strong>
                                  </div>
                                  <span class="val">
                                    <Show when={!m.done} fallback={<Trans>Done</Trans>}>
                                      <Coin size={13} /> {m.coins}
                                      <Show when={action}>
                                        <Symbol size={18}>chevron_right</Symbol>
                                      </Show>
                                    </Show>
                                  </span>
                                </EarnRow>
                              );
                            }}
                          </For>
                        </EarnList>
                        <Footnote><Trans>Challenges complete on their own a few seconds after you finish them.</Trans></Footnote>
                      </>
                    );
                  })()}
                </Show>

                {/* Earn */}
                <Show when={tab() === "earn"}>
                  <EarnList>
                    <EarnRow style={{ "animation-delay": "0ms" }}>
                      <span class="ico"><Symbol size={20}>event_available</Symbol></span>
                      <div class="txt">
                        <strong><Trans>Daily check-in</Trans></strong>
                        <span>{(() => { const bonus = p().rules.checkin_week_bonus; return t`Bigger every day you keep your streak, +${bonus} bonus every 7th day`; })()}</span>
                      </div>
                      <span class="val">+{p().next_checkin}</span>
                    </EarnRow>
                    <EarnRow style={{ "animation-delay": "40ms" }}>
                      <span class="ico"><Symbol size={20}>chat</Symbol></span>
                      <div class="txt">
                        <strong><Trans>Chat with people</Trans></strong>
                        <Meter><i style={{ width: `${Math.min(100, (p().today.chat / p().rules.chat_daily_cap) * 100)}%` }} /></Meter>
                      </div>
                      <span class="val">{p().today.chat}/{p().rules.chat_daily_cap}</span>
                    </EarnRow>
                    <EarnRow style={{ "animation-delay": "80ms" }}>
                      <span class="ico"><Symbol size={20}>headset_mic</Symbol></span>
                      <div class="txt">
                        <strong><Trans>Hang out in voice</Trans></strong>
                        <Meter><i style={{ width: `${Math.min(100, (p().today.voice / p().rules.voice_daily_cap) * 100)}%` }} /></Meter>
                      </div>
                      <span class="val">{p().today.voice}/{p().rules.voice_daily_cap}</span>
                    </EarnRow>
                    <EarnRow
                      data-clickable=""
                      style={{ "animation-delay": "120ms" }}
                      onClick={() => openModal({ type: "settings", config: "user", context: { page: "referrals" } })}
                    >
                      <span class="ico"><Symbol size={20}>person_add</Symbol></span>
                      <div class="txt">
                        <strong><Trans>Invite friends</Trans></strong>
                        <span>{(() => { const reward = p().rules.referral; return t`+${reward} for every friend who joins and verifies their email`; })()}</span>
                      </div>
                      <span class="val"><Symbol size={18}>chevron_right</Symbol></span>
                    </EarnRow>
                  </EarnList>

                  <EarnRow data-clickable="" style={{ "animation-delay": "160ms" }} onClick={() => setTab("challenges")}>
                    <span class="ico"><Symbol size={20}>flag</Symbol></span>
                    <div class="txt">
                      <strong><Trans>Challenges</Trans></strong>
                      <span><Trans>One-time rewards for setting things up</Trans></span>
                    </div>
                    <span class="val"><Symbol size={18}>chevron_right</Symbol></span>
                  </EarnRow>
                  <Footnote><Trans>Coins from chatting and voice are added every few minutes.</Trans></Footnote>
                </Show>

                </>
                }
              >
                {(b) => (
                  <BundlePage p={p()} bundle={b} onBack={() => navigate("/shop")} onBuy={() => buyBundle(b)} onGift={() => giftBundle(b)}>
                    <Grid>
                      <For each={bundleItems(p(), b)}>{(item, i) => <AnyCard p={p()} item={item} index={i()} />}</For>
                    </Grid>
                  </BundlePage>
                )}
              </Show>
                <CoinsBanner onLearnMore={() => navigate("/gang-coins")} />
              </Inner>
              </>
            )}
          </Show>
        </Scroll>
      </main>

      <Show when={toast()} keyed>
        {(m) => <Toast data-error={m.error ? "" : undefined}>{m.text}</Toast>}
      </Show>
      <Show when={cartOpen()}>
        <Portal>
          <CartOverlay onClick={(e) => e.target === e.currentTarget && setCartOpen(false)}>
            <CartDialog role="dialog" aria-modal="true" aria-label={t`Cart`}>
              <div class="top">
                <h2>
                  <Symbol size={20}>shopping_cart</Symbol>
                  <Trans>Cart</Trans>
                  <Show when={cart().length > 0}>
                    <span class="cnt">{cart().length}</span>
                  </Show>
                </h2>
                <button type="button" class="x" aria-label={t`Close`} onClick={() => setCartOpen(false)}>
                  <Symbol size={18}>close</Symbol>
                </button>
              </div>
              <div class="body">
                <Show
                  when={!cartDone()}
                  fallback={
                    <div class="done">
                      <span class="check"><Symbol size={28} fill>check</Symbol></span>
                      <strong><Trans>All yours!</Trans></strong>
                      <span><Trans>Your new items are in your collection.</Trans></span>
                    </div>
                  }
                >
                  <Show
                    when={cart().length > 0}
                    fallback={
                      <div class="empty">
                        <Symbol size={34}>shopping_cart</Symbol>
                        <strong><Trans>Your cart is empty</Trans></strong>
                        <span><Trans>Add frames, nameplates, or styles to buy them all at once.</Trans></span>
                      </div>
                    }
                  >
                    <For each={cart()}>
                      {(item) => (
                        <div class="row">
                          <div class="info">
                            <strong>{item.name}</strong>
                            <span>
                              <Coin size={14} /> {priceOf(item).toLocaleString()}
                            </span>
                          </div>
                          <button type="button" class="rem" aria-label={t`Remove`} onClick={() => toggleCart(item)}>
                            <Symbol size={17}>delete</Symbol>
                          </button>
                        </div>
                      )}
                    </For>
                  </Show>
                </Show>
              </div>
              <Show when={cartDone()}>
                <div class="foot">
                  <button
                    type="button"
                    class="buy"
                    onClick={() => {
                      setCartDone(false);
                      setCartOpen(false);
                    }}
                  >
                    <Trans>Done</Trans>
                  </button>
                </div>
              </Show>
              <Show when={!cartDone() && cart().length > 0}>
                <div class="foot">
                  <div class="tot">
                    <span><Trans>Total</Trans></span>
                    <strong>
                      <Coin size={17} /> {cartTotal().toLocaleString()}
                    </strong>
                  </div>
                  <div class="after">
                    <span><Trans>Balance after purchase</Trans></span>
                    <span>
                      <Coin size={13} /> {Math.max(0, (profile()?.balance ?? 0) - cartTotal()).toLocaleString()}
                    </span>
                  </div>
                  <div class="btns">
                    <button type="button" class="clear" onClick={() => setCart([])}>
                      <Trans>Clear</Trans>
                    </button>
                    <button
                      type="button"
                      class="buy"
                      disabled={cartBusy()}
                      onClick={checkoutCart}
                    >
                      <Show
                        when={!cartBusy()}
                        fallback={<Trans>Purchasing…</Trans>}
                      >
                        <Show
                          when={cartTotal() <= (profile()?.balance ?? 0)}
                          fallback={<Trans>Buy Gang Coins</Trans>}
                        >
                          <Trans>Purchase</Trans>
                        </Show>
                      </Show>
                    </button>
                  </div>
                </div>
              </Show>
            </CartDialog>
          </CartOverlay>
        </Portal>
      </Show>
    </Base>
  );
}

function Skeleton() {
  return (
    <Inner>
      <Shimmer style={{ width: "300px", height: "38px" }} />
      <Grid>
        <For each={[0, 1, 2, 3, 4, 5]}>{() => <Shimmer style={{ height: "196px" }} />}</For>
      </Grid>
    </Inner>
  );
}

const ACCENT = "#10b981";

const Base = styled("div", {
  base: { position: "relative", width: "100%", display: "flex", flexDirection: "column", minHeight: 0 },
});

const Scroll = styled("div", {
  base: {
    height: "100%",
    overflowY: "auto",
    overflowX: "hidden",
    padding: "0 24px 56px",
    // soft coloured light far behind the glass cards, darker toward the bottom
    background:
      "radial-gradient(ellipse 55% 35% at 10% 45%, color-mix(in srgb, #7C5CFF 13%, transparent), transparent 70%), radial-gradient(ellipse 50% 30% at 92% 70%, color-mix(in srgb, #F0407F 8%, transparent), transparent 70%), radial-gradient(ellipse 60% 30% at 50% 100%, color-mix(in srgb, #4F6BFF 9%, transparent), transparent 70%), linear-gradient(180deg, transparent 40%, rgba(0, 0, 0, 0.22))",
    backgroundAttachment: "local",
    scrollbarColor: "var(--md-sys-color-outline-variant) transparent",
  },
});

const Inner = styled("div", {
  base: {
    position: "relative",
    maxWidth: "1264px",
    width: "100%",
    margin: "0 auto",
    display: "flex",
    flexDirection: "column",
    gap: "20px",
  },
});

const Top = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginTop: "10px" },
});

const Wallet = styled("div", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    height: "40px",
    padding: "0 16px 0 10px",
    borderRadius: "12px",
    // glass over the hero art
    background: "rgba(2, 20, 14, 0.45)",
    backdropFilter: "blur(10px)",
    boxShadow: "inset 0 0 0 1px rgba(110, 231, 183, 0.22)",
    color: "#fff",
    "& .amount": { fontSize: "17px", fontWeight: 800, letterSpacing: "-0.01em", fontVariantNumeric: "tabular-nums" },
    "& img": { transition: "transform 0.4s cubic-bezier(.34,1.56,.64,1)" },
    _hover: { "& img": { transform: "rotate(-14deg) scale(1.1)" } },
  },
});

const Checkin = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "7px",
    height: "40px",
    padding: "0 14px 0 10px",
    borderRadius: "12px",
    border: "none",
    fontSize: "13px",
    fontWeight: 700,
    cursor: "default",
    color: "rgba(236, 253, 245, 0.85)",
    background: "rgba(2, 20, 14, 0.45)",
    backdropFilter: "blur(10px)",
    boxShadow: "inset 0 0 0 1px rgba(110, 231, 183, 0.22)",
    transition: "transform 0.15s, filter 0.15s, background 0.15s",
    "& .flame": { color: "#f97316", display: "grid" },
    "&[data-link]": {
      cursor: "pointer",
      color: "#fff",
      _hover: { background: "rgba(2, 20, 14, 0.7)", transform: "translateY(-1px)" },
      _active: { transform: "scale(0.97)" },
    },
    "&[data-ready]": {
      cursor: "pointer",
      color: "#062b22",
      background: "#fff",
      boxShadow: "0 0 0 1px rgba(52, 211, 153, 0.4), 0 8px 26px -6px rgba(52, 211, 153, 0.7)",
      "& .flame": { color: "#f97316", animation: "gangioBob 1.6s ease-in-out infinite" },
      _hover: { filter: "brightness(1.08)", transform: "translateY(-1px)" },
      _active: { transform: "scale(0.97)" },
    },
  },
});

const Tabs = styled("div", {
  base: {
    position: "relative",
    alignSelf: "flex-start",
    maxWidth: "100%",
    overflowX: "auto",
    overflowY: "hidden",
    "&::-webkit-scrollbar": { display: "none" },
    display: "inline-flex",
    padding: "4px",
    borderRadius: "12px",
    background: "var(--md-sys-color-surface-container)",
    "& .dot": {
      display: "inline-block",
      width: "7px",
      height: "7px",
      marginLeft: "6px",
      verticalAlign: "middle",
      borderRadius: "50%",
      background: "#ef4444",
    },
    "& .ind": {
      position: "absolute",
      top: "4px",
      bottom: "4px",
      borderRadius: "9px",
      background: "var(--md-sys-color-surface-container-highest)",
      boxShadow: "0 1px 3px rgba(0, 0, 0, 0.25)",
      transition: "left 0.25s cubic-bezier(.22,1,.36,1), width 0.25s cubic-bezier(.22,1,.36,1)",
    },
    "& button": {
      position: "relative",
      flexShrink: 0,
      whiteSpace: "nowrap",
      padding: "7px 14px",
      border: "none",
      background: "transparent",
      cursor: "pointer",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-outline)",
      transition: "color 0.15s",
      _hover: { color: "var(--md-sys-color-on-surface)" },
      "&[data-active]": { color: "var(--md-sys-color-on-surface)" },
    },
    "& button .new": {
      marginLeft: "6px",
      padding: "1px 6px",
      borderRadius: "999px",
      fontSize: "9.5px",
      fontWeight: 900,
      letterSpacing: "0.04em",
      verticalAlign: "1px",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
  },
});

const HeaderBar = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    alignItems: "center",
    gap: "12px",
    marginLeft: "10px",
    "& .tabs": {
      position: "relative",
      flex: 1,
      minWidth: 0,
      display: "flex",
      alignItems: "center",
      gap: "2px",
      overflowX: "auto",
      "&::-webkit-scrollbar": { display: "none" },
    },
    "& .tabs button": {
      position: "relative",
      flexShrink: 0,
      whiteSpace: "nowrap",
      padding: "10px 10px",
      border: "none",
      cursor: "pointer",
      fontSize: "13.5px",
      fontWeight: 600,
      color: "var(--md-sys-color-outline)",
      background: "transparent",
      transition: "color 0.15s",
      _hover: { color: "var(--md-sys-color-on-surface)" },
      "&[data-active]": { color: "var(--md-sys-color-on-surface)" },
    },
    "& .ind": {
      position: "absolute",
      bottom: 0,
      height: "2.5px",
      borderRadius: "2.5px 2.5px 0 0",
      background: "var(--md-sys-color-primary)",
      transition: "left 0.28s cubic-bezier(.22,1,.36,1), width 0.28s cubic-bezier(.22,1,.36,1)",
    },
    "& .sep": { flexShrink: 0, width: "1px", height: "16px", margin: "0 6px", background: "var(--gangio-divider)" },
    "& .dot": {
      position: "absolute",
      top: "8px",
      right: "5px",
      width: "6px",
      height: "6px",
      borderRadius: "50%",
      background: "#10b981",
    },
    "& .right": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      flexShrink: 0,
    },
    "& .wallet": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "30px",
      padding: "0 10px",
      borderRadius: "8px",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "rgba(255,255,255,0.07)",
    },
    "& .ghost": {
      position: "relative",
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "30px",
      padding: "0 11px",
      border: "none",
      borderRadius: "8px",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 700,
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "rgba(255,255,255,0.08)",
      transition: "background 0.14s",
      _hover: { background: "rgba(255,255,255,0.14)" },
    },
    "& .ghost .badge": {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      minWidth: "18px",
      height: "18px",
      padding: "0 5px",
      borderRadius: "999px",
      fontStyle: "normal",
      fontSize: "11px",
      fontWeight: 800,
      lineHeight: 1,
      color: "#fff",
      background: "var(--md-sys-color-primary)",
    },
    "@media (max-width: 720px)": {
      "& .tabs": { display: "none" },
      "& .ghost span": { display: "none" },
    },
  },
});

const TopBar = styled("div", {
  base: {
    position: "sticky",
    top: "-20px",
    zIndex: 5,
    display: "flex",
    alignItems: "center",
    gap: "12px",
    margin: "-20px -24px 0",
    padding: "10px 24px 0",
    background: "var(--md-sys-color-surface-container-lowest, var(--md-sys-color-surface))",
    borderBottom: "1px solid var(--gangio-divider)",
    "& .tabs": {
      position: "relative",
      flex: 1,
      minWidth: 0,
      display: "flex",
      alignItems: "center",
      gap: "2px",
      overflowX: "auto",
      "&::-webkit-scrollbar": { display: "none" },
    },
    "& .tabs button": {
      position: "relative",
      flexShrink: 0,
      whiteSpace: "nowrap",
      padding: "10px 12px 12px",
      border: "none",
      cursor: "pointer",
      fontSize: "14.5px",
      fontWeight: 600,
      color: "var(--md-sys-color-outline)",
      background: "transparent",
      transition: "color 0.15s",
      _hover: { color: "var(--md-sys-color-on-surface)" },
      "&[data-active]": { color: "var(--md-sys-color-on-surface)" },
    },
    "& .ind": {
      position: "absolute",
      bottom: 0,
      height: "3px",
      borderRadius: "3px 3px 0 0",
      background: "var(--md-sys-color-primary)",
      transition: "left 0.28s cubic-bezier(.22,1,.36,1), width 0.28s cubic-bezier(.22,1,.36,1)",
    },
    "& .sep": { flexShrink: 0, width: "1px", height: "18px", margin: "0 8px 2px", background: "var(--gangio-divider)" },
    "& .dot": {
      display: "inline-block",
      width: "7px",
      height: "7px",
      marginLeft: "6px",
      verticalAlign: "middle",
      borderRadius: "50%",
      background: "#ef4444",
    },
    "& .right": { display: "flex", alignItems: "center", gap: "8px", paddingBottom: "8px" },
    "& .wallet": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "34px",
      padding: "0 12px 0 8px",
      borderRadius: "10px",
      fontSize: "14px",
      fontWeight: 800,
      fontVariantNumeric: "tabular-nums",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .ghost": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "34px",
      padding: "0 12px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      whiteSpace: "nowrap",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background 0.15s, transform 0.12s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
      _active: { transform: "scale(0.97)" },
    },
    "@media (max-width: 760px)": { "& .ghost": { display: "none" } },
  },
});

const CheckinStrip = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "12px 14px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container-low)",
    boxShadow: "inset 0 0 0 1px var(--gangio-divider)",
    animation: "gangioNoteIn 0.3s cubic-bezier(.23, 1, .32, 1)",
    "& .flame": {
      display: "grid",
      placeItems: "center",
      width: "38px",
      height: "38px",
      borderRadius: "12px",
      color: "#f97316",
      background: "color-mix(in srgb, #f97316 14%, transparent)",
    },
    "& .flame span": { animation: "gangioBob 1.6s ease-in-out infinite" },
    "& .txt": { flex: 1, display: "flex", flexDirection: "column" },
    "& .txt strong": { fontSize: "14px" },
    "& .txt span": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& button": {
      height: "36px",
      padding: "0 16px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      fontSize: "13.5px",
      fontWeight: 800,
      color: "#fff",
      background: ACCENT,
      transition: "filter 0.15s, transform 0.12s",
      _hover: { filter: "brightness(1.08)" },
      _active: { transform: "scale(0.96)" },
    },
  },
});

const Collection = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    "& .banner": {
      position: "relative",
      height: "230px",
      borderRadius: "20px",
      overflow: "hidden",
      backgroundColor: "#06291f",
      backgroundSize: "cover",
      backgroundPosition: "70% 35%",
      animation: "gangioFadeUp 0.4s cubic-bezier(.22,1,.36,1) both",
    },
    // dim the left of the artwork so the title reads
    "& .banner::before": {
      content: '""',
      position: "absolute",
      inset: 0,
      background: "linear-gradient(90deg, rgba(3, 16, 12, 0.85) 0%, rgba(3, 16, 12, 0.35) 55%, transparent 80%)",
    },
    "& .text": { position: "relative", padding: "30px 32px", maxWidth: "460px", color: "#fff" },
    "& .eyebrow": {
      fontSize: "11.5px",
      fontWeight: 800,
      letterSpacing: "0.12em",
      textTransform: "uppercase",
      color: "#6ee7b7",
    },
    "& h1": { margin: "4px 0 6px", fontSize: "46px", lineHeight: 1, fontWeight: 900, letterSpacing: "-0.02em" },
    "& p": { margin: 0, fontSize: "14.5px", color: "rgba(255, 255, 255, 0.78)" },
    // cards ride up over the bottom of the banner
    "& .row": {
      position: "relative",
      display: "grid",
      gridTemplateColumns: "2fr 1fr 1fr",
      gap: "12px",
      marginTop: "-70px",
      padding: "0 16px",
    },
    "@media (max-width: 820px)": {
      "& .row": { gridTemplateColumns: "1fr 1fr" },
      "& .row > :first-child": { gridColumn: "1 / -1" },
    },
  },
});

const GenesisStrip = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "20px",
    padding: "18px 22px",
    borderRadius: "18px",
    background: "linear-gradient(180deg, color-mix(in srgb, #7C5CFF 10%, var(--md-sys-color-surface-container-high)), color-mix(in srgb, var(--md-sys-color-surface-container) 70%, transparent))", backdropFilter: "blur(16px)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-primary) 45%, transparent)",
    animation: "gangioFadeUp 0.4s 0.08s cubic-bezier(.22,1,.36,1) both",
    "& .art": {
      flexShrink: 0,
      display: "grid",
      placeItems: "center",
      width: "120px",
      height: "96px",
      borderRadius: "14px",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "inset 0 0 0 1px var(--gangio-divider)",
    },
    "& .art img": { width: "60px", height: "60px", borderRadius: "22%", transition: "transform 0.4s cubic-bezier(.34,1.56,.64,1)" },
    "&:hover .art img": { transform: "rotate(-8deg) scale(1.08)" },
    "& .txt": { flex: 1, minWidth: 0 },
    "& h3": { margin: "0 0 4px", fontSize: "22px", fontWeight: 900 },
    "& p": { margin: 0, fontSize: "13.5px", lineHeight: 1.45, color: "var(--md-sys-color-on-surface-variant)" },
    "& .cta": { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "10px" },
    "& .on": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      padding: "6px 12px",
      borderRadius: "999px",
      fontSize: "13px",
      fontWeight: 800,
      color: "#10b981",
      background: "color-mix(in srgb, #10b981 15%, transparent)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, #10b981 40%, transparent)",
    },
    "& .on i": { width: "7px", height: "7px", borderRadius: "50%", background: "#10b981", animation: "gangioBlink 1.6s ease-in-out infinite" },
    "& .cta strong": { fontSize: "22px", fontWeight: 900 },
    "& .btns": { display: "flex", gap: "8px" },
    "& .buy, & .gift": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "38px",
      padding: "0 16px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      fontSize: "13.5px",
      fontWeight: 800,
      transition: "filter 0.15s, transform 0.12s, background 0.15s",
      _active: { transform: "scale(0.97)" },
    },
    "& .buy": {
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _hover: { filter: "brightness(1.08)" },
    },
    "& .gift": {
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "@media (max-width: 700px)": { flexWrap: "wrap", "& .cta": { alignItems: "flex-start" } },
  },
});

const SectionHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    margin: "14px 0 12px",
    "& h2": { margin: 0, fontSize: "22px", fontWeight: 800, letterSpacing: "-0.01em" },
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "2px",
      height: "32px",
      padding: "0 8px 0 12px",
      border: "none",
      borderRadius: "999px",
      cursor: "pointer",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      boxShadow: "inset 0 0 0 1px var(--gangio-divider)",
      transition: "background 0.15s",
      _hover: { background: "var(--md-sys-color-surface-container)" },
      "& span": { transition: "transform 0.2s" },
      "&:hover span": { transform: "translateX(2px)" },
    },
  },
});

const Toolbar = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    flexWrap: "wrap",
    "& .chips": { display: "flex", gap: "6px" },
    "& .chips button": {
      height: "30px",
      padding: "0 12px",
      border: "1px solid var(--gangio-divider)",
      borderRadius: "999px",
      cursor: "pointer",
      fontSize: "12.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-outline)",
      background: "transparent",
      transition: "color 0.15s, background 0.15s, border-color 0.15s, transform 0.12s",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container)" },
      _active: { transform: "scale(0.96)" },
      "&[data-on]": {
        color: "var(--md-sys-color-on-surface)",
        borderColor: "transparent",
        background: "var(--md-sys-color-surface-container-highest)",
      },
    },
    "& .deal": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      fontSize: "12.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-primary)",
      "& img": { width: "16px", height: "16px" },
    },
    "& .sort-wrap": {
      position: "relative",
      marginLeft: "auto",
    },
    "& .sort-btn": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "32px",
      padding: "0 10px 0 12px",
      border: "1px solid var(--gangio-divider)",
      borderRadius: "999px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "12.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container)",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .sort-menu": {
      position: "absolute",
      top: "calc(100% + 6px)",
      right: 0,
      zIndex: 30,
      minWidth: "190px",
      padding: "6px",
      borderRadius: "14px",
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "0 18px 44px -12px rgba(0,0,0,0.65), inset 0 0 0 1px var(--gangio-divider)",
      "& button": {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "10px",
        width: "100%",
        padding: "8px 10px",
        border: "none",
        borderRadius: "9px",
        cursor: "pointer",
        textAlign: "left",
        font: "inherit",
        fontSize: "13px",
        fontWeight: 600,
        color: "var(--md-sys-color-on-surface)",
        background: "transparent",
        _hover: { background: "var(--md-sys-color-surface-container-high)" },
        "&[data-on]": {
          color: "var(--md-sys-color-primary)",
          background: "color-mix(in srgb, var(--md-sys-color-primary) 12%, transparent)",
        },
      },
    },
  },
});

const Featured = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "24px",
    padding: "22px 26px",
    borderRadius: "18px",
    background: "radial-gradient(60% 120% at 12% 50%, rgba(var(--rc), 0.22), transparent 70%), var(--md-sys-color-surface-container-low)",
    boxShadow: "inset 0 0 0 1px rgba(var(--rc), 0.25)",
    animation: "gangioFadeUp 0.4s cubic-bezier(.22,1,.36,1) both",
    "& .art": { flexShrink: 0, transition: "transform 0.4s cubic-bezier(.34,1.56,.64,1)" },
    "&:hover .art": { transform: "scale(1.05) rotate(-3deg)" },
    "& .info": { display: "flex", flexDirection: "column", gap: "6px", minWidth: 0 },
    "& .eyebrow": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      fontSize: "11px",
      fontWeight: 800,
      letterSpacing: "0.09em",
      textTransform: "uppercase",
      color: "rgb(var(--rc))",
    },
    "& h2": { margin: 0, fontSize: "24px", fontWeight: 800, letterSpacing: "-0.01em" },
    "& .rarity": { display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12.5px", fontWeight: 600, color: "var(--md-sys-color-outline)" },
    "& .rarity i": { width: "7px", height: "7px", borderRadius: "50%", background: "rgb(var(--rc))" },
    "& .buy": { display: "flex", gap: "8px", marginTop: "8px", flexWrap: "wrap" },
    "& .buy > button:first-child": { width: "auto", minWidth: "120px", height: "38px", fontSize: "13.5px" },
    "& .buy > button:nth-child(2)": { flex: "0 0 38px", height: "38px" },
    "& .peek": {
      height: "38px",
      padding: "0 14px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      boxShadow: "inset 0 0 0 1px var(--gangio-divider)",
      transition: "background 0.15s",
      _hover: { background: "var(--md-sys-color-surface-container)" },
    },
    "@media (max-width: 560px)": { flexDirection: "column", textAlign: "center", "& .buy": { justifyContent: "center" } },
  },
});

const SubTitle = styled("h3", {
  base: {
    "&[data-rarity]": { display: "flex", alignItems: "center", gap: "8px", marginTop: "14px", marginBottom: "-2px" },
    "&[data-rarity] i": { width: "8px", height: "8px", borderRadius: "50%", background: "rgb(var(--rc))" },
    "& .count": {
      padding: "1px 7px",
      borderRadius: "999px",
      fontSize: "10.5px",
      letterSpacing: 0,
      background: "var(--md-sys-color-surface-container-high)",
    },
    fontSize: "11px",
    fontWeight: 800,
    textTransform: "uppercase",
    letterSpacing: "0.09em",
    color: "var(--md-sys-color-outline)",
    marginTop: "6px",
    marginBottom: "-6px",
  },
});

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(220px, 244px))",
    gap: "22px",
    "@media (max-width: 560px)": { gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "12px" },
  },
});

const glow = cva({
  base: {},
  variants: {
    r: {
      common: { "--rc": "161, 161, 170" },
      rare: { "--rc": "34, 211, 238" },
      epic: { "--rc": "167, 139, 250" },
      legendary: { "--rc": "251, 191, 36" },
      mythic: { "--rc": "255, 104, 210" },
    },
  },
});

const Card = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    borderRadius: "20px",
    overflow: "hidden",
    background:
      "linear-gradient(180deg, color-mix(in srgb, var(--md-sys-color-surface-container-high) 92%, transparent), color-mix(in srgb, var(--md-sys-color-surface-container) 70%, transparent))",
    backdropFilter: "blur(16px)",
    boxShadow: "0 22px 44px -24px rgba(0, 0, 0, 0.75), inset 0 1px 0 rgba(255, 255, 255, 0.07), inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
    transform: "perspective(900px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))",
    animation: "gangioFadeUp 0.35s cubic-bezier(.22,1,.36,1) backwards",
    transition: "transform 0.35s cubic-bezier(.2,.8,.2,1), box-shadow 0.25s, background 0.15s",
    // the item stands in a soft light rising from the card's floor
    "& .stage": {
      position: "relative",
      height: "196px",
      display: "grid",
      placeItems: "center",
      padding: 0,
      border: "none",
      cursor: "pointer",
      color: "inherit",
      font: "inherit",
      background: "transparent",
      "&::before": {
        content: '""',
        position: "absolute",
        inset: 0,
        background:
          "radial-gradient(34% 10% at 50% 82%, color-mix(in srgb, var(--md-sys-color-primary) 38%, transparent), transparent)," +
          "radial-gradient(60% 58% at 50% 48%, color-mix(in srgb, var(--md-sys-color-primary) 20%, transparent), transparent 72%)",
        opacity: 0.85,
        transition: "opacity 0.2s",
      },
    },
    "& .art": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      maxWidth: "100%",
      transition: "transform 0.35s cubic-bezier(.34,1.56,.64,1)",
    },
    "& .nameprev": {
      fontSize: "26px",
      fontWeight: 700,
      lineHeight: 1.4,
      padding: "0 14px",
      maxWidth: "100%",
      textAlign: "center",
      overflowWrap: "anywhere",
    },
    "& .chip": {
      position: "absolute",
      top: "12px",
      left: "12px",
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      height: "22px",
      padding: "0 9px",
      borderRadius: "999px",
      fontSize: "11.5px",
      fontWeight: 800,
      color: "var(--md-sys-color-surface)",
      background: "var(--md-sys-color-on-surface)",
    },
    "&[data-equipped] .chip": { color: "#fff", background: ACCENT },
    "& .body": { position: "relative", display: "flex", flexDirection: "column", gap: "2px", padding: "4px 16px 16px" },
    "& .name": {
      fontSize: "18px",
      fontWeight: 800,
      lineHeight: 1.25,
      letterSpacing: "-0.01em",
      color: "var(--md-sys-color-on-surface)",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
    },
    "& .price": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      minHeight: "22px",
      fontSize: "14.5px",
      fontWeight: 700,
      fontVariantNumeric: "tabular-nums",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .price s": { fontWeight: 600, color: "var(--md-sys-color-outline)" },
    "& .price .off": { fontSize: "12.5px", fontWeight: 800, color: ACCENT },
    "& .state": { fontSize: "13.5px", fontWeight: 600, color: "var(--md-sys-color-outline)" },
    "& .buttons": { display: "flex", gap: "8px", marginTop: "12px" },
    "& .buttons > :first-child": { flex: 1, minWidth: 0 },
    "&:hover": {
      transform: "perspective(900px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)) translateY(-4px)",
      background: "var(--md-sys-color-surface-container)",
      "& .stage::before": { opacity: 1 },
      "& .art": { transform: "scale(1.06) translateY(-3px)" },
    },
    "&:has(.stage:active)": { transform: "perspective(900px) scale(0.98)" },
    "&[data-equipped]": { boxShadow: `inset 0 0 0 1.5px ${ACCENT}, 0 20px 40px -26px rgba(0, 0, 0, 0.8)` },
    "&[data-flash]": { animation: "gangioPop 0.45s ease-out" },
  },
});

const Action = styled("button", {
  base: {
    width: "100%",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "5px",
    height: "38px",
    padding: "0 12px",
    borderRadius: "10px",
    border: "none",
    cursor: "pointer",
    fontSize: "13.5px",
    fontWeight: 800,
    whiteSpace: "nowrap",
    transition: "transform 0.12s, filter 0.15s, background 0.15s, color 0.15s",
    _active: { transform: "scale(0.97)" },
    "& s": { opacity: 0.7, fontWeight: 600 },
    "&[data-kind=buy]": {
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _hover: { filter: "brightness(1.1)" },
    },
    "&[data-kind=equip]": {
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      _hover: {
        background: "color-mix(in srgb, var(--md-sys-color-primary) 22%, var(--md-sys-color-surface-container-highest))",
      },
    },
    "&[data-kind=remove]": {
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      _hover: { background: "rgba(239, 68, 68, 0.8)", color: "#fff" },
    },
    "&[data-kind=locked]": {
      cursor: "not-allowed",
      fontSize: "12.5px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
    },
    _disabled: { opacity: 0.9 },
  },
});

/** Gift / Cart icon button: next to the main button */
const IconBtn = styled("button", {
  base: {
    flexShrink: 0,
    display: "inline-grid",
    placeItems: "center",
    width: "38px",
    height: "38px",
    padding: 0,
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface)",
    background: "transparent",
    boxShadow: "inset 0 0 0 1px var(--gangio-divider)",
    transition: "background 0.15s, transform 0.12s, color 0.15s",
    _hover: { background: "var(--md-sys-color-surface-container-high)" },
    _active: { transform: "scale(0.96)" },
    "&[data-on]": {
      color: "var(--md-sys-color-primary)",
      boxShadow: "inset 0 0 0 1.5px var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 12%, transparent)",
    },
  },
});

const Gift = styled("button", {
  base: {
    flexShrink: 0,
    display: "inline-grid",
    placeItems: "center",
    width: "38px",
    height: "38px",
    padding: 0,
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface)",
    background: "transparent",
    boxShadow: "inset 0 0 0 1px var(--gangio-divider)",
    transition: "background 0.15s, transform 0.12s",
    _hover: { background: "var(--md-sys-color-surface-container-high)" },
    _active: { transform: "scale(0.96)" },
    "& span": { transition: "transform 0.25s cubic-bezier(.34,1.56,.64,1)" },
    "&:hover span": { transform: "rotate(-12deg) scale(1.12)" },
  },
});

const ShopBackdrop = styled("div", {
  base: {
    position: "relative",
    height: "150px",
    marginBottom: "-126px",
    overflow: "hidden",
    pointerEvents: "none",
    "& img": {
      width: "100%",
      height: "100%",
      objectFit: "cover",
      opacity: 0.42,
    },
    "& .fade": {
      position: "absolute",
      inset: 0,
      background: "linear-gradient(180deg, rgba(16, 14, 24, 0.15) 0%, var(--md-sys-color-surface) 95%)",
    },
  },
});

const CartOverlay = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 120,
    display: "grid",
    placeItems: "center",
    padding: "16px",
    background: "rgba(0, 0, 0, 0.65)",
    backdropFilter: "blur(4px)",
    animation: "gangioFade 0.16s ease-out",
  },
});

const CartDialog = styled("div", {
  base: {
    width: "100%",
    maxWidth: "430px",
    borderRadius: "18px",
    overflow: "hidden",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 24px 64px -16px rgba(0,0,0,0.65), inset 0 0 0 1px var(--gangio-divider)",
    animation: "gangioMenuRise 0.22s cubic-bezier(.23, 1, .32, 1)",
    "& button": { font: "inherit", cursor: "pointer" },
    "& .top": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "16px 20px",
      borderBottom: "1px solid var(--gangio-divider)",
      "& h2": { margin: 0, display: "flex", alignItems: "center", gap: "8px", fontSize: "18px", fontWeight: 800 },
      "& .cnt": {
        padding: "2px 8px",
        borderRadius: "999px",
        fontSize: "12px",
        background: "var(--md-sys-color-surface-container-highest)",
      },
      "& .x": {
        display: "grid",
        placeItems: "center",
        width: "30px",
        height: "30px",
        border: "none",
        borderRadius: "50%",
        color: "var(--md-sys-color-on-surface-variant)",
        background: "transparent",
        _hover: { background: "rgba(255,255,255,0.08)" },
      },
    },
    "& .body": {
      maxHeight: "340px",
      overflowY: "auto",
      padding: "14px 20px",
      display: "flex",
      flexDirection: "column",
      gap: "8px",
    },
    "& .empty, & .done": {
      padding: "28px 12px",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      textAlign: "center",
      gap: "6px",
      color: "var(--md-sys-color-on-surface-variant)",
      "& strong": { color: "var(--md-sys-color-on-surface)", fontSize: "16px" },
      "& span": { fontSize: "13px", maxWidth: "280px" },
    },
    "& .done .check": {
      width: "48px",
      height: "48px",
      borderRadius: "50%",
      display: "grid",
      placeItems: "center",
      marginBottom: "4px",
      color: "#fff",
      background: "#10b981",
    },
    "& .row": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "12px",
      padding: "10px 12px",
      borderRadius: "12px",
      background: "var(--md-sys-color-surface-container-high)",
      "& .info": { display: "flex", flexDirection: "column", gap: "2px" },
      "& .info strong": { fontSize: "14px", fontWeight: 700 },
      "& .info span": { display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "13px", fontWeight: 700 },
      "& .rem": {
        display: "grid",
        placeItems: "center",
        width: "32px",
        height: "32px",
        border: "none",
        borderRadius: "8px",
        color: "var(--md-sys-color-on-surface-variant)",
        background: "transparent",
        _hover: { color: "var(--md-sys-color-error)", background: "rgba(239, 68, 68, 0.12)" },
      },
    },
    "& .foot": {
      padding: "14px 20px 18px",
      borderTop: "1px solid var(--gangio-divider)",
      display: "flex",
      flexDirection: "column",
      gap: "12px",
      "& .tot": { display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "14px" },
      "& .tot strong": { display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "18px", fontWeight: 900 },
      "& .after": {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        fontSize: "12.5px",
        color: "var(--md-sys-color-on-surface-variant)",
        "& span:last-child": { display: "inline-flex", alignItems: "center", gap: "4px", fontWeight: 700 },
      },
      "& .btns": { display: "flex", gap: "8px", justifyContent: "flex-end" },
      "& .clear": {
        height: "38px",
        padding: "0 14px",
        border: "none",
        borderRadius: "10px",
        fontWeight: 700,
        color: "var(--md-sys-color-on-surface-variant)",
        background: "transparent",
        _hover: { background: "rgba(255,255,255,0.06)" },
      },
      "& .buy": {
        flex: 1,
        height: "38px",
        padding: "0 18px",
        border: "none",
        borderRadius: "10px",
        fontWeight: 800,
        color: "var(--md-sys-color-on-primary)",
        background: "var(--md-sys-color-primary)",
        _hover: { filter: "brightness(1.08)" },
        _disabled: { opacity: 0.45, cursor: "default" },
      },
    },
  },
});

const NamePreview = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    flexWrap: "wrap",
    padding: "16px 20px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container-low)",
    boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.04)",
    color: "var(--md-sys-color-on-surface)",
    animation: "gangioFadeUp 0.3s ease-out both",
    "& .lbl": { fontSize: "12px", fontWeight: 600, color: "var(--md-sys-color-outline)" },
    "& .name": { fontSize: "22px", lineHeight: 1.4 },
  },
});

const ColorRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    flexWrap: "wrap",
    padding: "12px 14px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container-low)",
    boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.04)",
    color: "var(--md-sys-color-on-surface)",
    "& .swatch": { width: "34px", height: "34px", borderRadius: "10px", flexShrink: 0, boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.15)", transition: "background 0.2s" },
    "& .text": { flex: 1, minWidth: "200px", display: "flex", flexDirection: "column", gap: "1px" },
    "& .text strong": { fontSize: "13px", fontWeight: 700 },
    "& .text span": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& > button": { width: "auto" },
    "& .picker": {
      position: "relative",
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "32px",
      padding: "0 12px",
      borderRadius: "10px",
      cursor: "pointer",
      fontSize: "12px",
      fontWeight: 800,
      color: "#0a0a0a",
      background: "#fff",
    },
    "& .picker input": { position: "absolute", inset: 0, opacity: 0, cursor: "pointer" },
  },
});

const EarnList = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "6px" },
});

const EarnRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "11px 14px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container-low)",
    color: "var(--md-sys-color-on-surface)",
    animation: "gangioFadeUp 0.3s ease-out both",
    transition: "background 0.15s, transform 0.15s",
    "& .ico": { display: "grid", placeItems: "center", width: "34px", height: "34px", borderRadius: "10px", color: "#34d399", background: "rgba(16, 185, 129, 0.12)", flexShrink: 0 },
    "& .txt": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "4px" },
    "& .txt strong": { fontSize: "13px", fontWeight: 700 },
    "& .txt span": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .val": { display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "13px", fontWeight: 800, fontVariantNumeric: "tabular-nums", color: "var(--md-sys-color-on-surface-variant)" },
    "&[data-clickable]": { cursor: "pointer", _hover: { background: "var(--md-sys-color-surface-container)", transform: "translateX(2px)" } },
    "&[data-done]": { opacity: 0.55 },
    "&[data-ready]": { boxShadow: "inset 0 0 0 1px rgba(16, 185, 129, 0.45)", background: "rgba(16, 185, 129, 0.06)" },
    "& .reward": { display: "inline-flex", alignItems: "center", gap: "3px", marginLeft: "8px", color: "#34d399" },
    "&[data-done] .ico": { color: "#34d399", background: "rgba(52, 211, 153, 0.12)" },
  },
});

const QuestHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: "12px",
    marginTop: "4px",
    "& > span": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "12px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
    },
  },
});

const ClaimButton = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "5px",
    height: "32px",
    padding: "0 14px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "13px",
    fontWeight: 800,
    color: "#fff",
    background: "linear-gradient(135deg, #10b981, #059669)",
    boxShadow: "0 6px 16px -8px rgba(16, 185, 129, 0.9)",
    animation: "gangioPop 1.6s ease-in-out infinite",
    _hover: { filter: "brightness(1.08)" },
    _disabled: { opacity: 0.6, cursor: "default", animation: "none" },
  },
});

const Meter = styled("div", {
  base: {
    height: "5px",
    borderRadius: "999px",
    background: "var(--md-sys-color-surface-container-highest)",
    overflow: "hidden",
    "& i": {
      display: "block",
      height: "100%",
      borderRadius: "999px",
      background: `linear-gradient(90deg, ${ACCENT}, #6ee7b7)`,
      transition: "width 0.8s cubic-bezier(.22,1,.36,1)",
    },
  },
});

const Toast = styled("div", {
  base: {
    position: "absolute",
    left: "50%",
    bottom: "24px",
    zIndex: 5,
    maxWidth: "min(480px, calc(100% - 32px))",
    padding: "10px 16px",
    borderRadius: "12px",
    fontSize: "13px",
    fontWeight: 700,
    color: "#fff",
    background: "rgba(24, 24, 27, 0.92)",
    backdropFilter: "blur(10px)",
    boxShadow: "0 12px 32px -12px rgba(0, 0, 0, 0.6), inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
    animation: "gangioToastIn 0.25s cubic-bezier(.22,1,.36,1) both",
    "&[data-error]": { background: "rgba(127, 29, 29, 0.95)" },
  },
});

const Shimmer = styled("div", {
  base: {
    borderRadius: "14px",
    background:
      "linear-gradient(90deg, var(--md-sys-color-surface-container-low) 0%, var(--md-sys-color-surface-container) 50%, var(--md-sys-color-surface-container-low) 100%)",
    backgroundSize: "200% 100%",
    animation: "gangioShimmer 1.4s linear infinite",
  },
});

const Footnote = styled("div", {
  base: { fontSize: "12px", color: "var(--md-sys-color-outline)", textAlign: "center", marginTop: "4px" },
});
