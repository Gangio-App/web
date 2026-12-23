import { For, Match, Show, Switch, createEffect, createMemo, createResource, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { useNavigate } from "@revolt/routing";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { User } from "stoat.js";
import { styled } from "styled-system/jsx";

import { ProfileFrameOverlay } from "@revolt/app/interface/ProfileFrame";
import { useModals } from "@revolt/modal";
import { GangCoin } from "@revolt/app/interface/GangCoin";
import { GENESIS_TIERS, genesisTierIcon, markGenesis } from "@revolt/app/interface/GenesisIcon";
import { useClient } from "@revolt/client";
import { ShopBarLinks, ShopTabsLinks } from "./ShopBar";
import { SceneArt, ShopHero } from "./ShopHero";
import { fetchShop, sentGenesisGift } from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { Avatar, Header, main } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { noteGenesisInterest } from "./GenesisOffer";
import { BoostSlots, CompareTable, FloatingBuy, GenesisFaq, GenesisHero, LookPreview, PerkShowcase, TierLadder, useTierNames } from "./GenesisShowcase";
import { GenesisWelcome } from "./GenesisWelcome";
import { HeaderIcon } from "./common/CommonHeader";

type Plan = {
  kind: "genesis" | "coins" | "gift" | "boost";
  months?: number;
  coins?: number;
  bonus?: number;
  days?: number;
  price: string;
  available: boolean;
};

export type Catalog = {
  mode: string;
  ready: boolean;
  monthly_coins: number;
  boost_slots: number;
  plans: Record<string, Plan>;
};

type Me = {
  active: boolean;
  until: string | null;
  plan: string | null;
  cancel_at_period_end: boolean;
  trialing: boolean;
  trial_eligible: boolean;
  since: string | null;
  boost_servers: (string | null)[];
  gifts: { code: string; days: number; redeemed: boolean; void: boolean; at: string }[];
  tier?: number;
  months_held?: number;
};

async function call<T>(path: string, token: string | undefined, body: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`/api/billing/public/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

const GENESIS_BADGE = "/assets/badges/genesis-tier-1.svg";

type PolarCheckout = { addEventListener: (ev: string, fn: (e: Event) => void) => void; close: () => void };
type PolarEmbed = {
  create: (url: string, opts: { theme?: "light" | "dark"; onLoaded?: () => void }) => Promise<PolarCheckout>;
};

/** Polar's embed script, pinned, loaded once on first use */
let polarEmbed: Promise<PolarEmbed> | undefined;
function loadPolarEmbed() {
  polarEmbed ??= new Promise<PolarEmbed>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/@polar-sh/checkout@0.6.1/dist/embed.global.js";
    s.async = true;
    s.onload = () => {
      const E = (window as unknown as { Polar?: { EmbedCheckout?: PolarEmbed } }).Polar?.EmbedCheckout;
      if (E) resolve(E);
      else reject(new Error("Polar embed missing"));
    };
    s.onerror = () => {
      polarEmbed = undefined;
      reject(new Error("Couldn't load Polar"));
    };
    document.head.appendChild(s);
  });
  return polarEmbed;
}

/**
 * Genesis: the paid membership, plus coin packs, gifts and codes
 */
/** Coin pack pictures, smallest pack first */
const PACK_ART = ["stack", "pile", "box", "chest"];

/** The chest with loose coins around it, for the Gang Coins heroes */
export function CoinScene() {
  return (
    <>
      <SceneArt name="coin-flat" class="far bob coin-a" />
      <SceneArt name="chest" class="mid chest" />
      <SceneArt name="mascot" class="near bob late ghost" />
      <SceneArt name="coin" class="near bob coin-b" />
    </>
  );
}

export function BuyGangCoins() {
  const state = useState();
  const navigate = useNavigate();
  const [pick, setPick] = createSignal<string>();
  const [wallet, { refetch: refresh }] = createResource(() =>
    fetchShop(state.auth.getSession()?.token).catch(() => null));
  const [catalog, { refetch }] = createResource(async () => {
    try {
      const response = await fetch("/api/billing/public/catalog", { cache: "no-store" });
      if (response.ok) return await response.json() as Catalog;
    } catch { /* Retry from the page */ }
    return null;
  });
  const packs = () => Object.entries<Plan>(catalog()?.plans ?? {})
    .filter(([, p]) => p.kind === "coins" && p.available && p.coins)
    .sort(([, a], [, b]) => a.coins! - b.coins!);
  /** The pack with the most coins for the money, when one stands out */
  const best = () => {
    const rate = (p: Plan) => p.coins! / (Number.parseFloat(p.price.replace(/[^\d.,]/g, "").replace(",", ".")) || Infinity);
    const [top, next] = packs().map(([key, p]) => ({ key, rate: rate(p) })).sort((a, b) => b.rate - a.rate);
    return top && next && top.rate > next.rate ? top.key : undefined;
  };
  const requested = new URLSearchParams(location.search).get("plan");
  let opened = false;
  createEffect(() => {
    if (!requested || opened || !catalog()?.ready || !packs().some(([key]) => key === requested)) return;
    opened = true;
    setPick(requested);
  });
  let timer: ReturnType<typeof setTimeout>;
  onCleanup(() => clearTimeout(timer));
  function paid() {
    setPick(undefined);
    void refresh();
    clearTimeout(timer);
    timer = setTimeout(() => void refresh(), 4000);
  }
  return (
    <Base>
      <ShopBarLinks balance={wallet()?.balance} buying />
      <main class={main()}>
        <Scroll>
          <ShopHero
            title={<Trans>Buy Gang Coins</Trans>}
            lead={<Trans>Top up your wallet for frames, name styles, gifts and server boosts.</Trans>}
            balance={wallet()?.balance.toLocaleString() ?? "…"}
            actions={<button class="cta" onClick={() => navigate("/shop")}><Trans>Open Gang Shop</Trans></button>}
            scene={<CoinScene />}
          />
          <ShopTabsLinks />
          <Page data-coins="">
            <Section>
              <Show when={!catalog.loading} fallback={<p role="status">…</p>}>
                <Show when={catalog()?.ready && packs().length} fallback={
                  <Notice role="alert">
                    <Trans>Coin packs are unavailable right now.</Trans>{" "}
                    <button onClick={() => void refetch()}><Trans>Try again</Trans></button>
                  </Notice>
                }>
                  <h2 class="sr"><Trans>Gang Coin packs</Trans></h2>
                  <div class="packs">
                    <For each={packs()}>{([key, plan], i) =>
                      <Pack type="button" data-best={best() === key ? "" : undefined} onClick={() => setPick(key)}>
                        <span class="art">
                          <img src={`/assets/web/shop/${PACK_ART[Math.min(i(), PACK_ART.length - 1)]}.webp`} alt="" draggable={false} />
                          <Show when={best() === key}><em><Trans>Best value</Trans></em></Show>
                        </span>
                        <strong><GangCoin size={24} />{plan.coins!.toLocaleString()}</strong>
                        <span class="bonus">{plan.bonus ? <Trans>Includes {plan.bonus.toLocaleString()} bonus coins</Trans> : "\u00a0"}</span>
                        <span class="price">{plan.price}</span>
                      </Pack>
                    }</For>
                  </div>
                </Show>
              </Show>
            </Section>
            <EarnFree>
              <img src="/assets/web/shop/coin.webp" alt="" draggable={false} />
              <div>
                <strong><Trans>Ways to earn</Trans></strong>
                <span><Trans>Chat, join voice and check in daily.</Trans></span>
              </div>
              <button onClick={() => navigate("/shop?tab=quests")}><Trans>Earn coins</Trans></button>
            </EarnFree>
          </Page>
        </Scroll>
      </main>
      <Show when={pick()} keyed>{key =>
        <PurchasePanel planKey={key} plans={catalog()!.plans} trial={false}
          onClose={() => setPick(undefined)} onPaid={paid} onGenesis={() => setPick(undefined)} />
      }</Show>
    </Base>
  );
}

export function Genesis() {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const token = () => state.auth.getSession()?.token;

  const [catalog] = createResource(() =>
    fetch("/api/billing/public/catalog").then((r) => r.json() as Promise<Catalog>),
  );
  const [me, { mutate, refetch }] = createResource(token, (tk) => call<Me>("me", tk).catch(() => null));

  const [busy, setBusy] = createSignal<string>();
  const [error, setError] = createSignal<string>();
  const [code, setCode] = createSignal("");
  const [redeemed, setRedeemed] = createSignal<string>();
  const [copied, setCopied] = createSignal<string>();
  /** The product whose purchase panel is open */
  const [pick, setPick] = createSignal<string>();
  const [giftTo, setGiftTo] = createSignal<User>();
  const [giftOpen, setGiftOpen] = createSignal(false);
  const [tab, setTab] = createSignal<"home" | "plans" | "compare">("home");
  const trial = () => !!me()?.trial_eligible;
  noteGenesisInterest(client().user?.id);

  const navigate = useNavigate();
  const { openModal } = useModals();
  const tierName = useTierNames();
  /** Whether the hero's button is on screen; the floating buy bar shows when it isn't */
  const [ctaOnScreen, setCtaOnScreen] = createSignal(true);
  /** Months until the next tier */
  const nextTierIn = () => {
    const next = GENESIS_TIERS[me()?.tier ?? 1];
    return next ? Math.max(1, next.months - (me()?.months_held ?? 0)) : 0;
  };
  /** The welcome screen after buying Genesis */
  const [celebrate, setCelebrate] = createSignal(false);

  /**
   * Payment went through: the webhook can land a few seconds later, so ask
   * every 1.5 s until the membership shows up, and update the page the moment
   * it does. `show` opens the welcome screen straight away.
   */
  let polling: number | undefined;
  function waitForGenesis(show: boolean) {
    if (show) {
      setCelebrate(true);
      const id = client().user?.id;
      if (id) markGenesis(id);
    }
    clearInterval(polling);
    let tries = 0;
    polling = setInterval(async () => {
      tries++;
      const next = await call<Me>("me", token()).catch(() => null);
      if (next) mutate(next);
      if (next?.active || tries > 40) {
        clearInterval(polling);
        if (next?.active) {
          const id = client().user?.id;
          if (id) markGenesis(id);
          // came back from a full-page checkout: celebrate a membership that just started
          if (!show && next.since && Date.now() - new Date(next.since).getTime() < 15 * 60 * 1000) {
            setCelebrate(true);
          }
        }
      }
    }, 1500) as unknown as number;
  }
  onCleanup(() => clearInterval(polling));

  // back from a full-page checkout (popup was blocked)
  if (new URLSearchParams(location.search).has("checkout")) {
    waitForGenesis(false);
  }

  // settings link to the gifts and codes at the bottom
  if (location.hash === "#genesis-gifts") {
    let done = false;
    createEffect(() => {
      if (done || !catalog() || me.loading) return;
      done = true;
      requestAnimationFrame(() => document.getElementById("genesis-gifts")?.scrollIntoView({ block: "center" }));
    });
  }

  // deep links from the Genesis card: ?plan=genesis_3m opens that plan, ?gift=1 the gift code
  {
    const q = new URLSearchParams(location.search);
    const want = q.has("gift") ? "gift_genesis_1m" : q.get("plan");
    if (want?.startsWith("coins_")) {
      onMount(() => navigate("/gang-coins/buy?plan=" + encodeURIComponent(want)));
    } else if (want) {
      let done = false;
      createEffect(() => {
        if (done || !catalog() || me.loading) return;
        done = true;
        history.replaceState(null, "", location.pathname);
        // a member asking for a plan just sees the page; gifts work for everyone
        if (want.startsWith("genesis_") && me()?.active && me()?.plan !== "code") return;
        if (catalog()!.ready && catalog()!.plans?.[want]?.available) setPick(want);
        else document.getElementById("genesis-plans")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  async function buy(product: string) {
    setError(undefined);
    setBusy(product);
    try {
      const { url } = await call<{ url: string }>("checkout", token(), { product });
      location.href = url;
    } catch (e) {
      setError((e as Error).message);
      setBusy(undefined);
      setPick(undefined);
    }
  }

  const manage = () => openModal({ type: "settings", config: "user", context: { page: "genesis" } });

  async function redeem(e: Event) {
    e.preventDefault();
    if (!code().trim()) return;
    setError(undefined);
    setRedeemed(undefined);
    setBusy("redeem");
    try {
      const r = await call<{ kind: string; days?: number; coins?: number }>("redeem", token(), { code: code() });
      setCode("");
      const coins = r.coins?.toLocaleString();
      setRedeemed(r.kind === "coins" ? t`${coins} Gang Coins added to your wallet` : t`Genesis added for ${r.days} days`);
      refetch();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(undefined);
    }
  }

  function copy(text: string) {
    navigator.clipboard.writeText(text);
    setCopied(text);
    setTimeout(() => setCopied((c) => (c === text ? undefined : c)), 1500);
  }

  const plan = (key: string) => catalog()?.plans[key];
  const can = (key: string) => !!catalog()?.ready && !!plan(key)?.available;
  const until = () => (me()?.until ? new Date(me()!.until!).toLocaleDateString() : "");

  const plans = () => [
    { key: "genesis_1m", title: t`Monthly`, per: t`a month`, note: t`Cancel any time` },
    { key: "genesis_3m", title: t`3 months`, per: t`every 3 months`, note: t`$3.33 a month · save 17%`, pick: true },
    { key: "genesis_12m", title: t`Yearly`, per: t`a year`, note: t`$3.33 a month · save 17%` },
  ];




  const scrollTo = (id: string, focusId?: string) => {
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (focusId) setTimeout(() => document.getElementById(focusId)?.focus({ preventScroll: true }), 260);
  };

  return (
    <Base>
      <Header placement="primary">
        <HeaderIcon>
          <img src="/assets/web/genesis-icon.svg" alt="" width={20} height={20} />
        </HeaderIcon>
        <Trans>Genesis</Trans>
        <BarNav>
          <button
            type="button"
            data-on={tab() === "home" ? "" : undefined}
            onClick={() => {
              setTab("home");
              scrollTo("genesis-hero");
            }}
          >
            <Trans>Home</Trans>
          </button>
          <Show when={!me()?.active || me()?.plan === "code"}>
            <button
              type="button"
              data-on={tab() === "plans" ? "" : undefined}
              onClick={() => {
                setTab("plans");
                scrollTo("genesis-plans");
              }}
            >
              <Trans>Plans</Trans>
            </button>
          </Show>
          <button
            type="button"
            data-on={tab() === "compare" ? "" : undefined}
            onClick={() => {
              setTab("compare");
              scrollTo("genesis-compare");
            }}
          >
            <Trans>Compare</Trans>
          </button>
        </BarNav>
        <BarActions>
          <button type="button" class="bar-btn" onClick={() => scrollTo("genesis-gifts", "genesis-redeem-input")}>
            <Symbol size={16}>confirmation_number</Symbol>
            <span><Trans>Redeem</Trans></span>
          </button>
          <button type="button" class="bar-btn primary" onClick={() => setGiftOpen(true)}>
            <Symbol size={16} fill>redeem</Symbol>
            <span><Trans>Gift Genesis</Trans></span>
          </button>
        </BarActions>
      </Header>
      <main class={main()}>
        <Scroll>
          <div id="genesis-hero" />
          {/* hero */}
          <GenesisHero
            tier={me()?.tier ?? 0}
            active={!!me()?.active}
            monthsHeld={me()?.months_held ?? 0}
            trial={trial()}
            onCtaVisible={(v) => setCtaOnScreen(v)}
            onCta={() => document.getElementById("genesis-plans")?.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            <Show when={catalog() && !catalog()!.ready}>
              <span class="pill">
                <Trans>Payments open soon</Trans>
              </span>
            </Show>
            <Show when={catalog()?.ready && catalog()?.mode !== "production"}>
              <span class="pill">
                <Trans>Test mode: no real money is charged</Trans>
              </span>
            </Show>
          </GenesisHero>
        <Page>

          <Show when={error()}>
            <Notice data-error="">{error()}</Notice>
          </Show>

          {/* your membership */}
          <Show when={me()?.active}>
            <Card class="status">
              <img src={genesisTierIcon(me()!.tier || 1)} alt="" />
              <div class="grow">
                <strong>
                  <Trans>You have Genesis · {tierName(me()!.tier || 1)}</Trans>
                </strong>
                <span>
                  <Show when={me()!.trialing}>
                    <Trans>Free trial</Trans>
                    {" · "}
                  </Show>
                  <Show
                    when={me()!.plan && me()!.plan !== "code"}
                    fallback={<Trans>Active until {until()}</Trans>}
                  >
                    <Show when={me()!.cancel_at_period_end} fallback={<Trans>Renews on {until()}</Trans>}>
                      <Trans>Ends on {until()}</Trans>
                    </Show>
                  </Show>
                </span>
              </div>
              <button class="ghost" onClick={manage}>
                <Trans>Manage plan</Trans>
              </button>
            </Card>

            <Section id="genesis-boosts">
              <h2>
                <Trans>Your boosts</Trans>
              </h2>
              <p class="sub">
                <Trans>Genesis comes with 2 server boosts. Use them from any server's Boost page.</Trans>
              </p>
              <BoostSlots slots={me()!.boost_servers} />
            </Section>
          </Show>

          <OrbitSet id="orbit" ref={el => { if (location.hash === "#orbit") requestAnimationFrame(() => el.scrollIntoView({ block: "center" })); }}>
            <div class="copy">
              <h2>Genesis Orbit</h2>
              <p><Trans>An animated avatar frame, profile frame and nameplate. Included with every active Genesis membership.</Trans></p>
              <Show when={me()?.active}>
                <button class="primary" onClick={() => openModal({ type: "settings", config: "user", context: { page: "decorations" } })}>
                  <Trans>Open Decorations</Trans>
                </button>
              </Show>
            </div>
            <div class="sample" aria-hidden="true">
              <ProfileFrameOverlay frame={{ url: "/shop-assets/genesis-orbit", color: "#d7b493" }} scale={0.78} />
              <video src="/shop-assets/genesis-orbit/plate.webm" autoplay muted loop playsinline />
              <Avatar src={client().user?.animatedAvatarURL} size={62} frame="/shop-assets/genesis-orbit/frame.webp" />
              <strong>{client().user?.displayName || client().user?.username || "Gangio"}</strong>
            </div>
          </OrbitSet>

          {/* how you look */}
          <Section>
            <h2>
              <Trans>Stand out everywhere</Trans>
            </h2>
            <p class="sub">
              <Trans>Your mark shows next to your name in chat, the member list and on your profile.</Trans>
            </p>
            <LookPreview tier={me()?.active ? me()!.tier || 1 : 1} />
          </Section>

          {/* tiers */}
          <Section>
            <h2>
              <Trans>A mark that grows with you</Trans>
            </h2>
            <p class="sub">
              <Show
                when={me()?.active && (me()!.tier ?? 0) < 5}
                fallback={<Trans>Stay with Genesis and your mark changes colour at 3, 6, 9 and 12 months.</Trans>}
              >
                <Trans>
                  {nextTierIn()} more months to {tierName((me()!.tier ?? 1) + 1)}.
                </Trans>
              </Show>
            </p>
            <TierLadder tier={me()?.active ? me()!.tier || 1 : 0} monthsHeld={me()?.months_held ?? 0} />
          </Section>

          {/* plans */}
          <Show when={!me()?.active || me()?.plan === "code"}>
            <Section id="genesis-plans">
              <h2>
                <Trans>Choose a plan</Trans>
              </h2>
              <div class="plans">
                <For each={plans()}>
                  {(p) => (
                    <PlanCard data-pick={p.pick ? "" : undefined}>
                      <Show when={p.pick || trial()}>
                        <span class="tag">
                          <Show when={trial()} fallback={<Trans>Popular</Trans>}>
                            <Trans>1 month free</Trans>
                          </Show>
                        </span>
                      </Show>
                      <span class="name">{p.title}</span>
                      <span class="price">
                        {plan(p.key)?.price ?? "—"}
                        <small> / {p.per}</small>
                      </span>
                      <span class="note">{p.note}</span>
                      <button class="primary gangio-trial" disabled={!can(p.key) || !!busy()} onClick={() => setPick(p.key)}>
                        <Show when={trial()} fallback={<Trans>Get Genesis</Trans>}>
                          <Trans>Start free month</Trans>
                        </Show>
                      </button>
                    </PlanCard>
                  )}
                </For>
              </div>
              <p class="fine">
                <Trans>
                  Renews automatically at the price shown until you cancel. Cancelling stops the next payment; Genesis stays on
                  until the end of the time you paid for. Payments are handled by Polar, our merchant of record; taxes are
                  added at checkout where they apply.
                </Trans>
              </p>
            </Section>
          </Show>

          {/* perks */}
          <Section>
            <h2>
              <Trans>What you get</Trans>
            </h2>
            <PerkShowcase monthlyCoins={catalog()?.monthly_coins ?? 1000} boostSlots={catalog()?.boost_slots ?? 2} />
          </Section>

          <Section id="genesis-compare">
            <h2>
              <Trans>Free or Genesis</Trans>
            </h2>
            <CompareTable />
          </Section>

          <Show when={pick() && catalog() ? pick() : undefined} keyed>
            {(key) => (
              <PurchasePanel
                planKey={key}
                plans={catalog()!.plans}
                trial={trial()}
                recipient={giftTo()}
                onClose={() => {
                  setPick(undefined);
                  setGiftTo(undefined);
                }}
                onGenesis={() => {
                  setPick(undefined);
                  setGiftTo(undefined);
                  waitForGenesis(true);
                }}
                onPaid={() => {
                  setPick(undefined);
                  setGiftTo(undefined);
                  refetch();
                  setTimeout(() => refetch(), 4000);
                }}
              />
            )}
          </Show>

          {/* gifts and codes */}
          <Section id="genesis-gifts" class="two">
            <Card class="col">
              <h3>
                <Symbol size={20}>redeem</Symbol>
                <Trans>Gift Genesis</Trans>
              </h3>
              <p class="sub">
                <Trans>Buy a one-time gift for a friend. Gift codes never renew.</Trans>
              </p>
              <div class="row">
                <button
                  class="primary"
                  disabled={(!can("gift_genesis_1m") && !can("gift_genesis_12m")) || !!busy()}
                  onClick={() => setGiftOpen(true)}
                >
                  <Trans>Gift Genesis</Trans>
                </button>
              </div>
              <Show when={me()?.gifts.length}>
                <div class="codes">
                  <For each={me()!.gifts}>
                    {(g) => (
                      <div class="code" data-used={g.redeemed || g.void ? "" : undefined}>
                        <code>{g.code}</code>
                        <span>
                          <Show
                            when={!g.redeemed && !g.void}
                            fallback={g.void ? <Trans>Refunded</Trans> : <Trans>Redeemed</Trans>}
                          >
                            <button class="copy" onClick={() => copy(g.code)}>
                              <Show when={copied() === g.code} fallback={<Trans>Copy</Trans>}>
                                <Trans>Copied</Trans>
                              </Show>
                            </button>
                          </Show>
                        </span>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </Card>

            <Card class="col">
              <h3>
                <Symbol size={20}>confirmation_number</Symbol>
                <Trans>Redeem a code</Trans>
              </h3>
              <p class="sub">
                <Trans>Codes can carry Genesis time or Gang Coins. Each code works once.</Trans>
              </p>
              <form class="row" onSubmit={redeem}>
                <input
                  id="genesis-redeem-input"
                  placeholder="GNG-XXXX-XXXX-XXXX"
                  value={code()}
                  onInput={(e) => setCode(e.currentTarget.value)}
                  spellcheck={false}
                />
                <button class="primary" type="submit" disabled={!code().trim() || busy() === "redeem"}>
                  <Trans>Redeem</Trans>
                </button>
              </form>
              <Show when={redeemed()}>
                <Notice>{redeemed()}</Notice>
              </Show>
            </Card>
          </Section>
          <Section>
            <h2>
              <Trans>Questions</Trans>
            </h2>
            <GenesisFaq />
          </Section>

          <Show when={!me()?.active && catalog()?.ready}>
            <FloatingBuy
              show={!ctaOnScreen()}
              trial={trial()}
              onClick={() => document.getElementById("genesis-plans")?.scrollIntoView({ behavior: "smooth", block: "start" })}
            />
          </Show>
        </Page>
        </Scroll>
      </main>
      <Show when={giftOpen()}>
        <GenesisGiftModal
          catalog={catalog()}
          busy={!!busy()}
          onClose={() => setGiftOpen(false)}
          onBuy={(planKey, recipient) => {
            setGiftOpen(false);
            setGiftTo(recipient);
            setPick(planKey);
          }}
        />
      </Show>
      <Show when={celebrate()}>
        <GenesisWelcome
          info={{
            trialing: me()?.trialing ?? trial(),
            until: me()?.until ?? null,
            monthlyCoins: catalog()?.monthly_coins ?? 1000,
            boostSlots: catalog()?.boost_slots ?? 2,
          }}
          onClose={() => setCelebrate(false)}
          onBoost={() => {
            setCelebrate(false);
            // the boosts section appears once the membership has loaded
            const go = (n = 0) => {
              const el = document.getElementById("genesis-boosts");
              if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
              else if (n < 20) setTimeout(() => go(n + 1), 300);
            };
            go();
          }}
          onShop={() => {
            setCelebrate(false);
            navigate("/shop");
          }}
        />
      </Show>
    </Base>
  );
}

/** Card networks Polar takes, drawn small for the checkout */
function CardBrands() {
  return (
    <span class="brands" aria-label="Visa, Mastercard, American Express">
      <svg viewBox="0 0 38 24" width="34" height="22" aria-hidden="true">
        <rect width="38" height="24" rx="4" fill="#fff" />
        <text x="19" y="16.5" text-anchor="middle" font-size="10" font-weight="900" font-style="italic" fill="#1a1f71" font-family="Arial, sans-serif">VISA</text>
      </svg>
      <svg viewBox="0 0 38 24" width="34" height="22" aria-hidden="true">
        <rect width="38" height="24" rx="4" fill="#252525" />
        <circle cx="15" cy="12" r="7" fill="#eb001b" />
        <circle cx="23" cy="12" r="7" fill="#f79e1b" fill-opacity="0.9" />
      </svg>
      <svg viewBox="0 0 38 24" width="34" height="22" aria-hidden="true">
        <rect width="38" height="24" rx="4" fill="#1f72cd" />
        <text x="19" y="15.5" text-anchor="middle" font-size="8.5" font-weight="900" fill="#fff" font-family="Arial, sans-serif">AMEX</text>
      </svg>
    </span>
  );
}

const PLAN_KEYS = ["genesis_12m", "genesis_3m", "genesis_1m"];

/**
 * Checkout: pick and review, then pay by card in the same window
 * (Polar's embedded checkout; card details never touch our servers)
 */
function PurchasePanel(props: {
  planKey: string;
  plans: Record<string, Plan>;
  trial: boolean;
  recipient?: User;
  /** the server a paid boost is for */
  server?: string;
  /** the terms were agreed to already, go straight to the card form */
  start?: boolean;
  onClose: () => void;
  onPaid: () => void;
  onGenesis: () => void;
}) {
  const { t } = useLingui();
  const state = useState();
  const navigate = useNavigate();
  const [key, setKey] = createSignal(props.planKey);
  const [agree, setAgree] = createSignal(!!props.start);
  const [step, setStep] = createSignal<"review" | "pay" | "done">(props.start ? "pay" : "review");
  const [url, setUrl] = createSignal<string>();
  const [dmChannelId, setDmChannelId] = createSignal<string>();
  let giftSent = false;
  let win: Window | null = null;
  let watch: number | undefined;
  let embedded: PolarCheckout | undefined;
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const [leaving, setLeaving] = createSignal(false);

  const plan = () => props.plans[key()];
  const kind = () => plan().kind;
  const trial = () => props.trial && kind() === "genesis";

  // Genesis gets the full welcome screen instead of the small thank-you
  createEffect(() => {
    if (step() === "done" && kind() === "genesis") props.onGenesis();
    // a boost shows up in the boost window itself
    if (step() === "done" && kind() === "boost") props.onPaid();
  });

  // Friend gift: poll for the created gift record and send the interactive DM card
  createEffect(() => {
    const to = props.recipient;
    if (step() !== "done" || !to || giftSent) return;
    giftSent = true;
    const tk = state.auth.getSession()?.token;
    let tries = 0;
    const poll = setInterval(async () => {
      tries++;
      try {
        const res = await sentGenesisGift(tk, to.id);
        if (res.gift?.id) {
          clearInterval(poll);
          const dm = await to.openDM();
          await dm.sendMessage({ content: `gangio:genesis-gift/${res.gift.id}` });
          setDmChannelId(dm.id);
          return;
        }
      } catch {
        // retry
      }
      if (tries >= 20) clearInterval(poll);
    }, 1200);
    onCleanup(() => clearInterval(poll));
  });

  const close = () => {
    if (leaving()) return;
    setLeaving(true);
    setTimeout(step() === "done" ? props.onPaid : props.onClose, 160);
  };
  /** They closed the card form: back to where they came from */
  const cancelled = () => (props.start ? close() : setStep("review"));
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    // only this window closes, not the one it was opened from
    e.stopPropagation();
    close();
  };
  // Polar's checkout frame reports back with postMessage
  const onMessage = (e: MessageEvent) => {
    if (!/(^|\.)polar\.sh$/.test(new URL(e.origin).hostname)) return;
    const data = (e.data ?? {}) as { event?: string; type?: string };
    const ev = data.event ?? data.type;
    if (ev === "loaded") setLoading(false);
    if (ev === "close" && step() === "pay") cancelled();
    if (ev === "success" || ev === "confirmed") setStep("done");
  };
  onMount(() => {
    document.addEventListener("keydown", onKey);
    window.addEventListener("message", onMessage);
    if (props.start) void pay();
  });
  onCleanup(() => {
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("message", onMessage);
    clearInterval(watch);
    embedded?.close();
  });

  /** Polar won't run inside a frame, so its card form opens in a small window we keep an eye on */
  function openWindow(href?: string) {
    const w = 480;
    const h = 760;
    const left = Math.max(0, window.screenX + (window.outerWidth - w) / 2);
    const top = Math.max(0, window.screenY + (window.outerHeight - h) / 2);
    win = window.open(href ?? "about:blank", "gangio-pay", `popup,width=${w},height=${h},left=${left},top=${top}`);
    return win;
  }

  function watchWindow() {
    clearInterval(watch);
    watch = window.setInterval(async () => {
      if (!win) return;
      let back = false;
      try {
        // Polar sends the window back to our own site once the payment goes through
        back = win.location.origin === location.origin && win.location.search.includes("checkout");
      } catch {
        // still on Polar's site
      }
      if (back) {
        clearInterval(watch);
        win.close();
        setStep("done");
        return;
      }
      if (win.closed) {
        clearInterval(watch);
        // closed by hand: if the payment did land anyway, still say thanks
        const me = await call<Me>("me", state.auth.getSession()?.token).catch(() => null);
        if (kind() === "genesis" && me?.active) setStep("done");
        else cancelled();
      }
    }, 700);
  }

  /**
   * Polar's embedded checkout: the card form opens as an overlay inside
   * Gangio itself, so it also works in the desktop app, where pop-ups and
   * leaving the site are blocked. Resolves false if it can't load (for
   * example when our domain isn't allowed under Polar's Embedding settings).
   */
  async function payEmbedded(url: string) {
    try {
      const Embed = await loadPolarEmbed();
      let ready = false;
      const opened = Embed.create(url, {
        theme: document.documentElement.dataset.theme === "light" ? "light" : "dark",
        onLoaded: () => (ready = true),
      });
      const checkout = await Promise.race([
        opened,
        new Promise<null>((r) => setTimeout(() => r(null), 12000)),
      ]);
      if (!checkout && !ready) {
        opened.then((c) => c.close()).catch(() => {});
        return false;
      }
      const c = checkout ?? (await opened);
      embedded = c;
      c.addEventListener("success", (e: Event) => {
        // stay in the app instead of following Polar's redirect
        e.preventDefault();
        c.close();
        setStep("done");
      });
      c.addEventListener("close", () => {
        embedded = undefined;
        if (step() === "pay") cancelled();
      });
      return true;
    } catch {
      return false;
    }
  }

  async function pay() {
    setError(undefined);
    setLoading(true);
    try {
      const { url } = await call<{ url: string }>("checkout", state.auth.getSession()?.token, {
        product: key(),
        ...(props.recipient ? { to: props.recipient.id } : {}),
        ...(props.server ? { server: props.server } : {}),
      });
      setUrl(url);
      setStep("pay");
      if (await payEmbedded(url)) return;
      // no embed: a small window we keep an eye on, or the whole page as a last resort
      const w = openWindow(url);
      if (!w || w.closed) {
        location.href = url;
        return;
      }
      watchWindow();
    } catch (e) {
      setStep("review");
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const periodLabel = (k: string) =>
    k === "genesis_1m" ? t`Monthly` : k === "genesis_3m" ? t`Every 3 months` : t`Yearly`;
  const perMonth = (k: string) =>
    k === "genesis_3m" ? t`$3.33/month, billed every 3 months` : k === "genesis_12m" ? t`$3.33/month, billed yearly` : "";
  const firstCharge = () => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  };
  const per = () => (key() === "genesis_1m" ? t`month` : key() === "genesis_3m" ? t`3 months` : t`year`);
  const title = () =>
    kind() === "coins"
      ? t`${(plan().coins ?? 0).toLocaleString()} Gang Coins`
      : kind() === "gift"
        ? key() === "gift_genesis_12m"
          ? t`Genesis gift · 1 year`
          : t`Genesis gift · 1 month`
        : kind() === "boost"
          ? t`Server boost · 30 days`
          : "GENESIS";
  const picture = () => (kind() === "boost" ? "/assets/web/boost.svg" : GENESIS_BADGE);
  const cta = () =>
    trial() ? t`Start free month` : kind() === "genesis" ? t`Get Genesis ${periodLabel(key())}` : t`Continue to payment`;

  return (
    <Portal>
      <Overlay data-leaving={leaving() ? "" : undefined} onClick={(e) => e.target === e.currentTarget && close()}>
        <Sheet role="dialog" aria-modal="true" data-step={step()}>
          <div class="top">
            <div>
              <h2>
                <Show when={step() === "pay"} fallback={<Trans>Checkout</Trans>}>
                  <Trans>Payment</Trans>
                </Show>
              </h2>
              <CardBrands />
            </div>
            <button class="x" aria-label={t`Close`} onClick={close}>
              <Symbol size={22}>close</Symbol>
            </button>
          </div>

          <Switch>
            {/* 1: pick and review */}
            <Match when={step() === "review"}>
              <div class="body">
                <div class="product">
                  <Show when={kind() === "coins"} fallback={<img src={picture()} alt="" />}>
                    <GangCoin size={30} />
                  </Show>
                  <span>{title()}</span>
                </div>

                <Show when={kind() === "genesis"}>
                  <div class="options">
                    <For each={PLAN_KEYS.filter((k) => props.plans[k])}>
                      {(k) => (
                        <label class="option" data-on={key() === k ? "" : undefined}>
                          <input type="radio" name="plan" checked={key() === k} onChange={() => setKey(k)} />
                          <span class="radio" />
                          <span class="name">
                            {periodLabel(k)}
                            <Show when={k !== "genesis_1m"}>
                              <span class="save">
                                <Trans>Save 17%</Trans>
                              </span>
                            </Show>
                          </span>
                          <span class="price">
                            <strong>{props.plans[k].price}</strong>
                            <Show when={perMonth(k)}>
                              <small>{perMonth(k)}</small>
                            </Show>
                          </span>
                        </label>
                      )}
                    </For>
                  </div>
                </Show>

                <Show when={trial()}>
                  <div class="trial">
                    <Symbol size={18}>celebration</Symbol>
                    <span>
                      <Trans>Your first month is free. Then {plan().price} every {per()}, from {firstCharge()}.</Trans>
                    </span>
                  </div>
                </Show>
              </div>

              <div class="foot">
                <div class="total">
                  <span>
                    <Trans>Today's total</Trans>
                  </span>
                  <strong>{trial() ? "$0.00" : plan().price}</strong>
                </div>
                <p class="legal">
                  <Show
                    when={kind() === "genesis"}
                    fallback={
                      <Trans>
                        I agree to the immediate delivery of my digital purchase and understand I lose my right to
                        withdraw once it's delivered, except as the refund policy allows.
                      </Trans>
                    }
                  >
                    <Show
                      when={trial()}
                      fallback={
                        <Trans>
                          You're signing up for a recurring subscription: {plan().price} plus any taxes every {per()}{" "}
                          until you cancel. Cancel any time from this page.
                        </Trans>
                      }
                    >
                      <Trans>
                        You're starting a free trial of a recurring subscription. Unless you cancel before{" "}
                        {firstCharge()}, you'll be charged {plan().price} plus any taxes every {per()} until you
                        cancel. One free month per account.
                      </Trans>
                    </Show>
                  </Show>
                </p>
                <label class="agree">
                  <input type="checkbox" checked={agree()} onChange={(e) => setAgree(e.currentTarget.checked)} />
                  <span class="box">
                    <Symbol size={16}>check</Symbol>
                  </span>
                  <Trans>I agree to these terms</Trans>
                </label>
                <Show when={error()}>
                  <span class="err">{error()}</span>
                </Show>
                <div class="buttons">
                  <button class="back" onClick={close}>
                    <Trans>Back</Trans>
                  </button>
                  <button class="go" disabled={!agree() || loading()} onClick={pay}>
                    <Show when={!loading()} fallback={<span class="spin" />}>
                      {cta()}
                    </Show>
                  </button>
                </div>
              </div>
            </Match>

            {/* 2: card details, Polar's form */}
            <Match when={step() === "pay"}>
              <div class="body waiting">
                <span class="spin big" />
                <h3>
                  <Show when={!loading()} fallback={<Trans>Opening secure payment…</Trans>}>
                    <Trans>Finish paying in the secure window</Trans>
                  </Show>
                </h3>
                <Show when={!loading()}>
                  <p>
                    <Trans>
                      Enter your card in the Polar window that just opened. This closes by itself once the payment goes
                      through.
                    </Trans>
                  </p>
                </Show>
                <div class="summary">
                  <span>{title()}</span>
                  <strong>{trial() ? "$0.00" : plan().price}</strong>
                </div>
                <Show when={!loading()}>
                  <button class="reopen" onClick={() =>
                      win && !win.closed
                        ? win.focus()
                        : payEmbedded(url()!).then((ok) => ok || openWindow(url()))
                    }>
                    <Symbol size={16}>open_in_new</Symbol>
                    <Trans>Show the payment window</Trans>
                  </button>
                </Show>
              </div>
              <div class="foot slim">
                <span class="secure">
                  <Symbol size={14}>lock</Symbol>
                  <Trans>Card details go straight to our payment partner, Polar. Gangio never sees them.</Trans>
                </span>
                <button
                  class="back"
                  onClick={() => {
                    clearInterval(watch);
                    win?.close();
                    cancelled();
                  }}
                >
                  <Trans>Back</Trans>
                </button>
              </div>
            </Match>

            {/* 3: thanks */}
            <Match when={step() === "done"}>
              <div class="body done">
                <div class="burst">
                  <Show when={kind() === "coins"} fallback={<img src={GENESIS_BADGE} alt="" />}>
                    <GangCoin size={56} />
                  </Show>
                </div>
                <h3>
                  <Show
                    when={kind() === "genesis"}
                    fallback={
                      <Show
                        when={kind() === "coins"}
                        fallback={
                          <Show
                            when={props.recipient}
                            fallback={<Trans>Your gift code is on its way</Trans>}
                          >
                            <Trans>Gift sent to {props.recipient!.displayName}!</Trans>
                          </Show>
                        }
                      >
                        <Trans>Coins on the way!</Trans>
                      </Show>
                    }
                  >
                    <Trans>Welcome to Genesis!</Trans>
                  </Show>
                </h3>
                <p>
                  <Show
                    when={props.recipient}
                    fallback={<Trans>It can take a few seconds to show up. Thanks for supporting Gangio.</Trans>}
                  >
                    <Trans>They'll get a notification and an interactive gift card in your DM to activate it.</Trans>
                  </Show>
                </p>
                <div style={{ display: "flex", gap: "10px" }}>
                  <Show when={dmChannelId()}>
                    {(cid) => (
                      <button
                        class="back"
                        onClick={() => {
                          navigate(`/channel/${cid()}`);
                          close();
                        }}
                      >
                        <Trans>Open DM</Trans>
                      </button>
                    )}
                  </Show>
                  <button class="go" onClick={close}>
                    <Trans>Done</Trans>
                  </button>
                </div>
              </div>
            </Match>
          </Switch>
        </Sheet>
      </Overlay>
    </Portal>
  );
}

/** Paying for a server boost: straight to the card form, the terms are shown in the boost window */
export function BoostPurchase(props: {
  planKey: string;
  catalog: Catalog;
  server: string;
  onClose: () => void;
  onPaid: () => void;
}) {
  return (
    <PurchasePanel
      start
      planKey={props.planKey}
      plans={props.catalog.plans}
      trial={false}
      server={props.server}
      onClose={props.onClose}
      onPaid={props.onPaid}
      onGenesis={props.onPaid}
    />
  );
}

/**
 * Paying for Genesis away from its page: the card form, then the welcome
 * screen. Used by the offer window, where the terms were shown already.
 */
export function GenesisPurchase(props: {
  planKey: string;
  catalog: Catalog;
  trial: boolean;
  onClose: () => void;
  /** What "use your boosts" does; opens the Genesis page when left out */
  onBoost?: () => void;
}) {
  const state = useState();
  const client = useClient();
  const navigate = useNavigate();
  const [paid, setPaid] = createSignal(false);
  const [me, setMe] = createSignal<Me>();
  let polling: ReturnType<typeof setInterval> | undefined;
  onCleanup(() => clearInterval(polling));

  function welcome() {
    setPaid(true);
    const id = client().user?.id;
    if (id) markGenesis(id);
    // the payment can take a few seconds to reach us
    let tries = 0;
    clearInterval(polling);
    polling = setInterval(async () => {
      const next = await call<Me>("me", state.auth.getSession()?.token).catch(() => null);
      if (next) setMe(next);
      if (next?.active || ++tries > 40) clearInterval(polling);
    }, 1500);
  }
  const leave = (path: string) => {
    props.onClose();
    navigate(path);
  };

  return (
    <Show
      when={paid()}
      fallback={
        <PurchasePanel
          start
          planKey={props.planKey}
          plans={props.catalog.plans}
          trial={props.trial}
          onClose={props.onClose}
          onPaid={props.onClose}
          onGenesis={welcome}
        />
      }
    >
      <GenesisWelcome
        info={{
          trialing: me()?.active ? me()!.trialing : props.trial,
          until: me()?.until ?? null,
          monthlyCoins: props.catalog.monthly_coins,
          boostSlots: props.catalog.boost_slots,
        }}
        onClose={props.onClose}
        onBoost={() => (props.onBoost ? props.onBoost() : leave("/genesis"))}
        onShop={() => leave("/shop")}
      />
    </Show>
  );
}

const Overlay = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 100,
    display: "grid",
    placeItems: "center",
    padding: "16px",
    background: "rgba(0, 0, 0, 0.6)",
    animation: "gangioFade 0.16s ease-out",
    "&[data-leaving]": { opacity: 0, transition: "opacity 0.16s" },
    "&[data-leaving] > div": { transform: "scale(0.96) translateY(6px)", transition: "transform 0.16s" },
  },
});

const Sheet = styled("div", {
  base: {
    position: "relative",
    width: "100%",
    maxWidth: "460px",
    maxHeight: "calc(100vh - 32px)",
    display: "flex",
    flexDirection: "column",
    borderRadius: "18px",
    overflow: "hidden",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 24px 64px -16px rgba(0, 0, 0, 0.6), inset 0 0 0 1px var(--gangio-divider)",
    animation: "gangioMenuRise 0.26s cubic-bezier(.23, 1, .32, 1)",
    transition: "max-width 0.3s cubic-bezier(.23, 1, .32, 1)",

    "& button": { font: "inherit", cursor: "pointer" },
    "& .top": {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "flex-start",
      padding: "20px 20px 14px",
      borderBottom: "1px solid var(--gangio-divider)",
      "& h2": { margin: "0 0 8px", fontSize: "20px", fontWeight: 800 },
    },
    "& .brands": { display: "flex", gap: "6px" },
    "& .brands svg": { borderRadius: "4px", boxShadow: "0 0 0 1px rgba(255,255,255,0.08)" },
    "& .x": {
      display: "grid",
      placeItems: "center",
      width: "34px",
      height: "34px",
      border: "none",
      borderRadius: "50%",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "background 0.15s, transform 0.2s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)", transform: "rotate(90deg)" },
    },
    "& .body": {
      display: "flex",
      flexDirection: "column",
      gap: "12px",
      padding: "16px 20px",
      overflowY: "auto",
    },
    "& .product": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      fontSize: "20px",
      fontWeight: 900,
      fontStyle: "italic",
      letterSpacing: "0.02em",
      "& img": { width: "30px", height: "30px" },
    },
    "& .options": { display: "flex", flexDirection: "column", gap: "8px" },
    "& .option": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "14px",
      borderRadius: "12px",
      cursor: "pointer",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1px transparent",
      transition: "background 0.15s, box-shadow 0.15s",
      animation: "gangioNoteIn 0.25s cubic-bezier(.23, 1, .32, 1) backwards",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
      "&[data-on]": { boxShadow: "inset 0 0 0 1.5px var(--md-sys-color-primary)" },
      "& input": { position: "absolute", opacity: 0, pointerEvents: "none" },
      "& .radio": {
        flexShrink: 0,
        width: "20px",
        height: "20px",
        borderRadius: "50%",
        boxShadow: "inset 0 0 0 2px var(--md-sys-color-outline)",
        transition: "box-shadow 0.2s cubic-bezier(.34, 1.56, .64, 1)",
      },
      "&[data-on] .radio": {
        boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary), inset 0 0 0 6px var(--md-sys-color-surface-container-high), inset 0 0 0 10px var(--md-sys-color-primary)",
      },
      "& .name": { flex: 1, display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "15px" },
      "& .save": {
        padding: "2px 8px",
        borderRadius: "999px",
        fontSize: "11px",
        fontWeight: 800,
        color: "#fff",
        background: "#10b981",
      },
      "& .price": { display: "flex", flexDirection: "column", alignItems: "flex-end", textAlign: "right" },
      "& .price strong": { fontSize: "15px" },
      "& .price small": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    },
    "& .trial": {
      display: "flex",
      gap: "10px",
      padding: "12px 14px",
      borderRadius: "12px",
      fontSize: "13.5px",
      color: "#10b981",
      background: "color-mix(in srgb, #10b981 12%, transparent)",
      animation: "gangioNoteIn 0.3s cubic-bezier(.23, 1, .32, 1)",
      "& span:first-child": { flexShrink: 0 },
    },
    "& .foot": {
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      padding: "14px 20px 18px",
      borderTop: "1px solid var(--gangio-divider)",
      "&.slim": { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: "12px" },
    },
    "& .total": {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "baseline",
      fontSize: "18px",
      fontWeight: 800,
      "& strong": { fontVariantNumeric: "tabular-nums" },
    },
    "& .legal": { margin: 0, fontSize: "12px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
    "& .agree": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      fontSize: "14px",
      fontWeight: 600,
      cursor: "pointer",
      "& input": { position: "absolute", opacity: 0, pointerEvents: "none" },
      "& .box": {
        display: "grid",
        placeItems: "center",
        width: "22px",
        height: "22px",
        borderRadius: "6px",
        color: "transparent",
        boxShadow: "inset 0 0 0 2px var(--md-sys-color-outline)",
        transition: "background 0.15s, color 0.15s, box-shadow 0.15s, transform 0.2s cubic-bezier(.34, 1.56, .64, 1)",
      },
      "& input:checked + .box": {
        color: "#fff",
        background: "#10b981",
        boxShadow: "none",
        transform: "scale(1.08)",
      },
      "& input:focus-visible + .box": { outline: "2px solid var(--md-sys-color-primary)", outlineOffset: "2px" },
    },
    "& .err": { fontSize: "13px", fontWeight: 600, color: "#f87171" },
    "& .buttons": { display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "4px" },
    "& .back": {
      padding: "10px 6px",
      border: "none",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      _hover: { textDecoration: "underline" },
    },
    "& .go": {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      minWidth: "170px",
      height: "44px",
      padding: "0 18px",
      border: "none",
      borderRadius: "10px",
      fontSize: "14.5px",
      fontWeight: 800,
      color: "#fff",
      background: "#10b981",
      transition: "filter 0.15s, transform 0.12s, opacity 0.15s",
      "&:hover:not(:disabled)": { filter: "brightness(1.08)", transform: "translateY(-1px)" },
      "&:active:not(:disabled)": { transform: "scale(0.97)" },
      "&:disabled": { opacity: 0.45, cursor: "default" },
    },
    "& .waiting": { alignItems: "center", textAlign: "center", padding: "30px 26px 24px", gap: "10px" },
    "& .waiting h3": { margin: "8px 0 0", fontSize: "19px", fontWeight: 800 },
    "& .waiting p": { margin: 0, maxWidth: "340px", fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .spin.big": { width: "34px", height: "34px", borderWidth: "3px", color: "var(--md-sys-color-primary)" },
    "& .summary": {
      display: "flex",
      justifyContent: "space-between",
      alignSelf: "stretch",
      marginTop: "8px",
      padding: "12px 14px",
      borderRadius: "10px",
      fontSize: "14px",
      fontWeight: 700,
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .reopen": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      marginTop: "4px",
      padding: "8px 12px",
      border: "none",
      borderRadius: "8px",
      fontWeight: 700,
      fontSize: "13px",
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .secure": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      fontSize: "12px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .spin": {
      width: "18px",
      height: "18px",
      borderRadius: "50%",
      border: "2px solid currentColor",
      borderRightColor: "transparent",
      animation: "gangioSpin 0.7s linear infinite",
    },
    "& .done": { alignItems: "center", textAlign: "center", padding: "28px 24px 24px" },
    "& .done h3": { margin: "6px 0 0", fontSize: "22px", fontWeight: 800 },
    "& .done p": { margin: 0, color: "var(--md-sys-color-on-surface-variant)" },
    "& .burst": {
      display: "grid",
      placeItems: "center",
      width: "92px",
      height: "92px",
      borderRadius: "28px",
      background: "var(--md-sys-color-surface-container-high)",
      animation: "tagArtIn 0.6s cubic-bezier(.34, 1.56, .64, 1)",
      "& img": { width: "60px", height: "60px" },
    },
  },
});

const Base = styled("div", {
  base: { position: "relative", width: "100%", display: "flex", flexDirection: "column", minHeight: 0 },
});

const Scroll = styled("div", {
  base: {
    position: "relative",
    height: "100%",
    overflowY: "auto",
    overflowX: "hidden",
    // soft coloured light far behind the glass tiles, darker toward the bottom
    background:
      "radial-gradient(ellipse 55% 40% at 12% 55%, color-mix(in srgb, #7C5CFF 13%, transparent), transparent 70%), radial-gradient(ellipse 50% 35% at 90% 75%, color-mix(in srgb, #F0407F 9%, transparent), transparent 70%), radial-gradient(ellipse 60% 30% at 50% 100%, color-mix(in srgb, #4F6BFF 10%, transparent), transparent 70%), linear-gradient(180deg, transparent 40%, rgba(0, 0, 0, 0.25))",
    backgroundAttachment: "local",
  },
});

const Page = styled("div", {
  base: {
    width: "100%",
    maxWidth: "1080px",
    margin: "0 auto",
    padding: "8px 24px 64px",
    display: "flex",
    flexDirection: "column",
    gap: "44px",
    color: "var(--md-sys-color-on-surface)",
    "&[data-coins]": { containerType: "inline-size", maxWidth: "1264px", gap: "22px", marginTop: "-14px" },
    "& .pill": {
      alignSelf: "flex-start",
      padding: "4px 10px",
      borderRadius: "999px",
      fontSize: "12px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    },
    "& button": { font: "inherit", cursor: "pointer" },
    "& button.primary": {
      padding: "10px 16px",
      border: "none",
      borderRadius: "10px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      transition: "filter var(--transitions-fast), transform 0.12s cubic-bezier(.23, 1, .32, 1)",
      "&:hover:not(:disabled)": { filter: "brightness(1.08)", transform: "translateY(-1px)" },
      "&:active:not(:disabled)": { transform: "scale(0.97)" },
    },
    "& button.ghost": {
      padding: "9px 14px",
      border: "1px solid var(--gangio-divider)",
      borderRadius: "10px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background-color var(--transitions-fast)",
      "&:hover:not(:disabled)": { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& button:disabled": { opacity: 0.5, cursor: "default" },
  },
});


const Notice = styled("div", {
  base: {
    padding: "10px 14px",
    borderRadius: "10px",
    fontSize: "14px",
    fontWeight: 600,
    color: "#10b981",
    background: "color-mix(in srgb, #10b981 12%, transparent)",
    animation: "gangioNoteIn 0.25s cubic-bezier(.23, 1, .32, 1)",
    "&[data-error]": { color: "#f87171", background: "color-mix(in srgb, #ef4444 12%, transparent)" },
  },
});

const Card = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    padding: "18px",
    borderRadius: "20px",
    background:
      "linear-gradient(180deg, color-mix(in srgb, var(--md-sys-color-surface-container-high) 92%, transparent), color-mix(in srgb, var(--md-sys-color-surface-container) 70%, transparent))",
    backdropFilter: "blur(16px)",
    border: "1px solid rgba(255, 255, 255, 0.06)",
    boxShadow: "0 22px 44px -22px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.07)",
    "&.status img": { width: "48px", height: "48px", borderRadius: "13px" },
    "& .grow": { flex: 1, display: "flex", flexDirection: "column", gap: "2px" },
    "& .grow span": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "&.col": { flexDirection: "column", alignItems: "stretch", gap: "10px" },
    "& h3": { display: "flex", alignItems: "center", gap: "8px", margin: 0, fontSize: "16px" },
    "& .row": { display: "flex", gap: "8px", flexWrap: "wrap" },
    "& .row > *": { flex: 1 },
    "& input": {
      minWidth: 0,
      padding: "10px 12px",
      border: "1px solid var(--gangio-divider)",
      borderRadius: "10px",
      font: "inherit",
      fontFamily: "var(--fonts-monospace, monospace)",
      letterSpacing: "0.04em",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      outline: "none",
      "&:focus": { borderColor: "var(--md-sys-color-primary)" },
    },
    "& .row > button": { flex: "0 0 auto" },
    "& .codes": { display: "flex", flexDirection: "column", gap: "6px" },
    "& .code": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "8px 10px",
      borderRadius: "10px",
      fontSize: "13px",
      background: "var(--md-sys-color-surface-container-high)",
      "&[data-used]": { opacity: 0.5 },
    },
    "& .copy": {
      padding: "3px 10px",
      border: "none",
      borderRadius: "6px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
  },
});

const OrbitSet = styled("section", {
  base: {
    display: "flex", flexWrap: "wrap", alignItems: "center", gap: "24px",
    padding: "30px 26px 34px", borderRadius: "24px", color: "white",
    background: "radial-gradient(ellipse at 82% 50%, #513375, transparent 57%), linear-gradient(120deg,#121120,#211932)",
    boxShadow: "inset 0 0 0 1px #cabaff2e",
    "& .copy": { flex: "1 1 270px" },
    "& h2": { margin: 0, fontSize: "28px", fontWeight: 900, color: "#ffeed7" },
    "& p": { margin: "8px 0", fontSize: "15px", lineHeight: 1.5, color: "#e1dbf7" },
    "& .primary": { marginTop: "10px" },
    "& .sample": {
      position: "relative", isolation: "isolate", minWidth: 0, flex: "1 1 300px",
      margin: "52px auto 0", maxWidth: "400px", borderRadius: "18px",
      padding: "20px", display: "flex", gap: "15px", alignItems: "center", background: "#080918",
    },
    "& video": { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "right", borderRadius: "inherit", zIndex: -1 },
    "& strong": { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textShadow: "0 1px 5px #09071c" },
  },
});

const Section = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    "& h2": { margin: 0, fontSize: "26px", fontWeight: 900, letterSpacing: "-0.02em" },
    "& .sub": { margin: 0, fontSize: "14px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .fine": { margin: 0, fontSize: "12px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
    "& .plans": { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" },
    "& .perks": { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "10px" },
    "& .packs": { display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "16px" },
    "& .sr": { position: "absolute", width: "1px", height: "1px", overflow: "hidden", clipPath: "inset(50%)" },
    "@container (max-width: 860px)": { "& .packs": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" } },
    "@container (max-width: 400px)": {
      "& .packs": { gap: "10px" },
      "& .packs .art": { height: "150px" },
      "& .packs .art img": { width: "140px", height: "140px" },
      "& .packs strong": { fontSize: "21px" },
    },
    "& .slots": { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "10px" },
    "&.two": { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "12px" },
  },
});

const PlanCard = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    padding: "24px 20px 20px",
    borderRadius: "20px",
    background:
      "linear-gradient(180deg, color-mix(in srgb, var(--md-sys-color-surface-container-high) 92%, transparent), color-mix(in srgb, var(--md-sys-color-surface-container) 70%, transparent))",
    backdropFilter: "blur(16px)",
    border: "1px solid rgba(255, 255, 255, 0.06)",
    boxShadow: "0 22px 44px -22px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.07)",
    transition: "transform 0.25s cubic-bezier(.23, 1, .32, 1), border-color 0.2s, box-shadow 0.25s",
    "&:hover": {
      transform: "translateY(-4px)",
      borderColor: "color-mix(in srgb, #7C5CFF 55%, transparent)",
      boxShadow: "0 28px 50px -22px rgba(0, 0, 0, 0.8), 0 0 0 1px color-mix(in srgb, #7C5CFF 30%, transparent)",
    },
    "&[data-pick]": {
      borderColor: "#7C5CFF",
      boxShadow: "0 28px 60px -24px color-mix(in srgb, #7C5CFF 70%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.1)",
    },
    "& button.primary": { height: "44px", borderRadius: "12px", background: "#7C5CFF", color: "#fff" },
    "& .tag": {
      position: "absolute",
      top: "-10px",
      right: "14px",
      padding: "2px 10px",
      borderRadius: "999px",
      fontSize: "11px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
    "& .name": { fontSize: "14px", fontWeight: 700, color: "var(--md-sys-color-on-surface-variant)" },
    "& .price": { fontSize: "28px", fontWeight: 800, letterSpacing: "-0.02em" },
    "& .price small": { fontSize: "14px", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
    "& .note": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)", marginBottom: "8px" },
  },
});


const Pack = styled("button", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    minWidth: 0,
    padding: "0 16px 16px",
    border: "none",
    borderRadius: "22px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 24px 44px -26px rgba(0, 0, 0, 0.8), inset 0 0 0 1px rgba(255, 255, 255, 0.07)",
    animation: "gangioFadeUp 0.4s cubic-bezier(.22, 1, .36, 1) backwards",
    transition: "transform 0.22s cubic-bezier(.23, 1, .32, 1), box-shadow 0.2s",
    "&:nth-child(2)": { animationDelay: "0.05s" },
    "&:nth-child(3)": { animationDelay: "0.1s" },
    "&:nth-child(4)": { animationDelay: "0.15s" },
    "&[data-best]": { boxShadow: "0 24px 44px -26px rgba(0, 0, 0, 0.8), inset 0 0 0 2px #7C5CFF" },
    "& .art": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      alignSelf: "stretch",
      height: "212px",
      margin: "0 -16px 14px",
      borderRadius: "22px 22px 0 0",
      background: "radial-gradient(60% 62% at 50% 56%, #7d5af5, transparent), linear-gradient(180deg, #33208a, #432aa8)",
    },
    "& .art img": { width: "200px", height: "200px", objectFit: "contain", transition: "transform 0.35s cubic-bezier(.34, 1.56, .64, 1)" },
    "& .art em": {
      position: "absolute",
      top: "12px",
      left: "12px",
      padding: "4px 10px",
      borderRadius: "8px",
      fontStyle: "normal",
      fontSize: "12px",
      fontWeight: 800,
      color: "#23134f",
      background: "#ffd35c",
    },
    "& strong": { display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "26px", fontWeight: 900, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" },
    "& .bonus": { minHeight: "20px", margin: "3px 0 14px", fontSize: "13px", fontWeight: 700, lineHeight: 1.4, color: "#10b981" },
    "& .price": {
      display: "grid",
      placeItems: "center",
      alignSelf: "stretch",
      height: "44px",
      marginTop: "auto",
      borderRadius: "12px",
      fontSize: "16px",
      fontWeight: 800,
      color: "#fff",
      background: "#7C5CFF",
      transition: "background 0.15s",
    },
    "&:hover:not(:disabled)": { transform: "translateY(-5px)" },
    "&:hover:not(:disabled) .art img": { transform: "scale(1.07) translateY(-3px)" },
    "&:hover:not(:disabled) .price": { background: "#6b4bf0" },
    "&:active:not(:disabled)": { transform: "scale(0.98)" },
    _focusVisible: { outline: "3px solid #b7a4ff", outlineOffset: "3px" },
  },
});

/** Coins without paying, under the packs */
const EarnFree = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    padding: "14px 18px 14px 14px",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
    "& img": { width: "58px", height: "58px" },
    "& div": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
    "& strong": { fontSize: "17px", fontWeight: 800 },
    "& div span": { fontSize: "14px", color: "var(--md-sys-color-on-surface-variant)" },
    "& button": {
      flexShrink: 0,
      height: "42px",
      padding: "0 18px",
      border: "none",
      borderRadius: "12px",
      fontSize: "14px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      transition: "filter 0.15s",
      _hover: { filter: "brightness(1.15)" },
    },
  },
});

const Slot = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "10px 12px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container)",
    border: "1px dashed var(--gangio-divider)",
    "&[data-on]": { borderStyle: "solid", borderColor: "#10b981" },
    "& img": { width: "22px", height: "22px", filter: "grayscale(1) opacity(.6)" },
    "&[data-on] img": { filter: "none" },
    "& select": {
      flex: 1,
      minWidth: 0,
      padding: "8px",
      border: "none",
      borderRadius: "8px",
      font: "inherit",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
    },
  },
});

const BarNav = styled("nav", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    marginLeft: "12px",
    "& button": {
      height: "28px",
      padding: "0 10px",
      border: "none",
      borderRadius: "8px",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 600,
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "background 0.14s, color 0.14s",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "rgba(255,255,255,0.06)" },
      "&[data-on]": {
        color: "var(--md-sys-color-on-surface)",
        background: "rgba(255,255,255,0.1)",
      },
    },
    "@media (max-width: 720px)": { display: "none" },
  },
});

const BarActions = styled("div", {
  base: {
    marginLeft: "auto",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    "& .bar-btn": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "30px",
      padding: "0 12px",
      border: "none",
      borderRadius: "8px",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 700,
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "rgba(255,255,255,0.08)",
      transition: "background 0.14s, filter 0.14s",
      _hover: { background: "rgba(255,255,255,0.14)" },
    },
    "& .bar-btn.primary": {
      color: "#fff",
      background: "linear-gradient(135deg, #7c5cff, #a855f7)",
      _hover: { filter: "brightness(1.08)" },
    },
    "@media (max-width: 560px)": { "& .bar-btn span": { display: "none" }, "& .bar-btn": { padding: "0 8px" } },
  },
});

/**
 * Micup-inspired 2-step Genesis gifting modal in Gangio's style:
 * Step 1: Who is this gift for? (friend picker)
 * Step 2: Send a gift (plan selection + confirm)
 */
function GenesisGiftModal(props: {
  catalog: Catalog | undefined;
  busy: boolean;
  onClose: () => void;
  onBuy: (planKey: "gift_genesis_1m" | "gift_genesis_12m", recipient: User) => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const [query, setQuery] = createSignal("");
  const [recipient, setRecipient] = createSignal<User>();
  const [selected, setSelected] = createSignal<"gift_genesis_12m" | "gift_genesis_1m">("gift_genesis_12m");
  const [agree, setAgree] = createSignal(false);

  const friends = createMemo(() =>
    client()
      .users.toList()
      .filter((u) => u.relationship === "Friend" && !u.bot)
      .sort((a, b) => Number(b.online) - Number(a.online) || a.displayName.localeCompare(b.displayName)),
  );
  const shown = () => {
    const q = query().trim().toLowerCase();
    return q
      ? friends().filter((u) => u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q))
      : friends();
  };

  const plan = (k: string) => props.catalog?.plans[k];
  const ready = () => !!props.catalog?.ready && !!plan(selected())?.available;

  onMount(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && props.onClose();
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });

  return (
    <Portal>
      <Overlay onClick={(e) => e.target === e.currentTarget && props.onClose()}>
        <GiftSheet
          role="dialog"
          aria-modal="true"
          data-wide={recipient() ? "" : undefined}
          aria-label={recipient() ? t`Send a gift` : t`Who is this gift for?`}
        >
          <div class="top">
            <div class="title-wrap">
              <Show when={recipient()}>
                <button type="button" class="icon-back" aria-label={t`Back`} onClick={() => { setRecipient(undefined); setAgree(false); }}>
                  <Symbol size={18}>arrow_back</Symbol>
                </button>
              </Show>
              <h2>
                <Show when={recipient()} fallback={<Trans>Who is this gift for?</Trans>}>
                  <Trans>Send a gift</Trans>
                </Show>
              </h2>
            </div>
            <button type="button" class="x" aria-label={t`Close`} onClick={props.onClose}>
              <Symbol size={18}>close</Symbol>
            </button>
          </div>

          <Show
            when={recipient()}
            fallback={
              <div class="step1">
                <div class="search">
                  <Symbol size={18}>search</Symbol>
                  <input
                    autofocus
                    placeholder={t`Search friends`}
                    value={query()}
                    onInput={(e) => setQuery(e.currentTarget.value)}
                  />
                </div>
                <div class="friends">
                  <Show
                    when={shown().length}
                    fallback={
                      <div class="empty">
                        <Show when={friends().length} fallback={<Trans>Add some friends to send them Genesis gifts.</Trans>}>
                          <Trans>No friends match that.</Trans>
                        </Show>
                      </div>
                    }
                  >
                    <For each={shown()}>
                      {(u) => (
                        <div class="friend-row">
                          <Avatar size={36} src={u.animatedAvatarURL} fallback={u.displayName} />
                          <div class="who">
                            <strong>{u.displayName}</strong>
                            <span>@{u.username}</span>
                          </div>
                          <button type="button" class="pick-btn" onClick={() => setRecipient(u)}>
                            <Trans>Gift</Trans>
                          </button>
                        </div>
                      )}
                    </For>
                  </Show>
                </div>
              </div>
            }
          >
            {(to) => (
              <>
                <div class="step2">
                  <div class="art-box">
                    <div class="art-glow" />
                    <img src={GENESIS_BADGE} alt="" />
                  </div>
                  <div class="details">
                    <div class="recipient">
                      <Avatar size={38} src={to().animatedAvatarURL} fallback={to().displayName} />
                      <div>
                        <small><Trans>Gift for</Trans></small>
                        <strong>{to().displayName}</strong>
                        <span>@{to().username}</span>
                      </div>
                    </div>

                    <div class="options">
                      <button
                        type="button"
                        class="option"
                        data-on={selected() === "gift_genesis_1m" ? "" : undefined}
                        onClick={() => setSelected("gift_genesis_1m")}
                      >
                        <span class="radio" />
                        <span class="meta">
                          <strong><Trans>Genesis · 1 month</Trans></strong>
                        </span>
                        <span class="price">{plan("gift_genesis_1m")?.price ?? "—"}</span>
                      </button>
                      <button
                        type="button"
                        class="option"
                        data-on={selected() === "gift_genesis_12m" ? "" : undefined}
                        onClick={() => setSelected("gift_genesis_12m")}
                      >
                        <span class="radio" />
                        <span class="meta">
                          <strong>
                            <Trans>Genesis · 1 year</Trans>
                            <span class="save"><Trans>Save 17%</Trans></span>
                          </strong>
                        </span>
                        <span class="price">{plan("gift_genesis_12m")?.price ?? "—"}</span>
                      </button>
                    </div>

                    <div class="summary-price">
                      <span>{selected() === "gift_genesis_12m" ? t`Genesis · 1 year` : t`Genesis · 1 month`}</span>
                      <strong>{plan(selected())?.price ?? "—"}</strong>
                    </div>
                    <p class="taxes">
                      <Trans>Taxes included</Trans>
                    </p>

                    <label class="agree">
                      <input type="checkbox" checked={agree()} onChange={(e) => setAgree(e.currentTarget.checked)} />
                      <span>
                        <Trans>
                          I want my purchase delivered right after payment and any service (such as Genesis) to start immediately. I acknowledge that I lose my right of withdrawal for digital content once it is delivered, and for services once they are fully performed; if I withdraw from a service earlier, I pay for the time already provided. I have read the{" "}
                          <a href="/paid-services" target="_blank" rel="noreferrer">
                            Refund Policy
                          </a>
                          .
                        </Trans>
                      </span>
                    </label>

                    <div class="legal-fine">
                      <p>
                        <Trans>Polar is the seller of this order and handles refunds under its own terms and the law.</Trans>
                      </p>
                      <p>
                        <Trans>
                          One-time payment. It does not renew. Payments are processed by Polar Software, Inc., our reseller and Merchant of Record. Each price shows the currency you pay in. Taxes are included in the price.
                        </Trans>
                      </p>
                    </div>

                    <Show when={props.catalog && !ready()}>
                      <p class="note"><Trans>Gifts aren't available right now.</Trans></p>
                    </Show>
                  </div>
                </div>

                <div class="foot">
                  <button type="button" class="back" onClick={() => { setRecipient(undefined); setAgree(false); }}>
                    <Trans>Cancel</Trans>
                  </button>
                  <button
                    type="button"
                    class="go"
                    disabled={!ready() || !agree() || props.busy}
                    onClick={() => props.onBuy(selected(), to())}
                  >
                    <Symbol size={18} fill>redeem</Symbol>
                    <Trans>Purchase</Trans>
                  </button>
                </div>
              </>
            )}
          </Show>
        </GiftSheet>
      </Overlay>
    </Portal>
  );
}

const GiftSheet = styled("div", {
  base: {
    width: "100%",
    maxWidth: "440px",
    borderRadius: "18px",
    overflow: "hidden",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 24px 64px -16px rgba(0, 0, 0, 0.65), inset 0 0 0 1px var(--gangio-divider)",
    animation: "gangioMenuRise 0.24s cubic-bezier(.23, 1, .32, 1)",
    transition: "max-width 0.22s ease",
    "&[data-wide]": { maxWidth: "600px" },
    "& button": { font: "inherit", cursor: "pointer" },
    "& .top": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "16px 20px",
      borderBottom: "1px solid var(--gangio-divider)",
      "& .title-wrap": { display: "flex", alignItems: "center", gap: "8px" },
      "& h2": { margin: 0, fontSize: "18px", fontWeight: 800 },
    },
    "& .icon-back": {
      display: "grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      border: "none",
      borderRadius: "50%",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { background: "rgba(255,255,255,0.08)", color: "var(--md-sys-color-on-surface)" },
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
    "& .step1": { padding: "16px 20px 20px", display: "flex", flexDirection: "column", gap: "12px" },
    "& .search": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      height: "38px",
      padding: "0 12px",
      borderRadius: "10px",
      background: "var(--md-sys-color-surface-container-high)",
      color: "var(--md-sys-color-on-surface-variant)",
      "& input": {
        flex: 1,
        border: "none",
        outline: "none",
        background: "transparent",
        color: "var(--md-sys-color-on-surface)",
        font: "inherit",
        fontSize: "14px",
      },
    },
    "& .friends": {
      display: "flex",
      flexDirection: "column",
      gap: "4px",
      maxHeight: "320px",
      overflowY: "auto",
    },
    "& .empty": {
      padding: "28px 12px",
      textAlign: "center",
      fontSize: "13.5px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .friend-row": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "8px 10px",
      borderRadius: "10px",
      transition: "background 0.12s",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
      "& .who": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column" },
      "& .who strong": { fontSize: "14px", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
      "& .who span": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
      "& .pick-btn": {
        height: "30px",
        padding: "0 14px",
        border: "none",
        borderRadius: "8px",
        fontSize: "13px",
        fontWeight: 700,
        color: "var(--md-sys-color-on-surface)",
        background: "var(--md-sys-color-surface-container-highest)",
        _hover: { background: "#7c5cff", color: "#fff" },
      },
    },
    "& .step2": {
      display: "grid",
      gridTemplateColumns: "180px 1fr",
      gap: "18px",
      padding: "20px",
      "@media (max-width: 560px)": { gridTemplateColumns: "1fr" },
    },
    "& .art-box": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      minHeight: "150px",
      borderRadius: "14px",
      overflow: "hidden",
      background: "var(--md-sys-color-surface-container-high)",
      border: "1px solid rgba(168, 85, 247, 0.25)",
      "& .art-glow": {
        position: "absolute",
        inset: 0,
        background: "radial-gradient(circle, rgba(124, 92, 255, 0.38) 0%, transparent 72%)",
      },
      "& img": { position: "relative", width: "68px", height: "68px", filter: "drop-shadow(0 8px 20px rgba(124, 92, 255, 0.6))" },
    },
    "& .details": { display: "flex", flexDirection: "column", gap: "12px", minWidth: 0 },
    "& .recipient": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      "& div": { display: "flex", flexDirection: "column", lineHeight: 1.25 },
      "& small": { fontSize: "11px", color: "var(--md-sys-color-on-surface-variant)", fontWeight: 700 },
      "& strong": { fontSize: "14.5px", fontWeight: 800 },
      "& span": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    },
    "& .options": { display: "flex", flexDirection: "column", gap: "8px" },
    "& .option": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      width: "100%",
      padding: "10px 12px",
      border: "none",
      borderRadius: "10px",
      textAlign: "left",
      color: "inherit",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1px transparent",
      transition: "background 0.14s, box-shadow 0.14s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
      "&[data-on]": { boxShadow: "inset 0 0 0 1.5px #7c5cff" },
      "& .radio": {
        width: "16px",
        height: "16px",
        borderRadius: "50%",
        flexShrink: 0,
        border: "2px solid var(--md-sys-color-on-surface-variant)",
      },
      "&[data-on] .radio": {
        borderColor: "#7c5cff",
        boxShadow: "inset 0 0 0 3.5px var(--md-sys-color-surface-container-high)",
        background: "#7c5cff",
      },
      "& .meta": { flex: 1 },
      "& .meta strong": { display: "flex", alignItems: "center", gap: "6px", fontSize: "13.5px", fontWeight: 700 },
      "& .save": {
        padding: "2px 6px",
        borderRadius: "999px",
        fontSize: "10.5px",
        fontWeight: 700,
        color: "#10b981",
        background: "rgba(16, 185, 129, 0.16)",
      },
      "& .price": { fontSize: "13.5px", fontWeight: 800 },
    },
    "& .summary-price": {
      display: "flex",
      alignItems: "baseline",
      justifyContent: "space-between",
      paddingTop: "4px",
      "& span": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
      "& strong": { fontSize: "22px", fontWeight: 900 },
    },
    "& .taxes": { margin: "-8px 0 0", fontSize: "11.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .agree": {
      display: "flex",
      alignItems: "flex-start",
      gap: "8px",
      fontSize: "11.5px",
      lineHeight: 1.45,
      color: "var(--md-sys-color-on-surface-variant)",
      cursor: "pointer",
      "& input": { marginTop: "2px", accentColor: "var(--md-sys-color-primary)" },
      "& a": { color: "var(--md-sys-color-primary)", textDecoration: "underline" },
    },
    "& .legal-fine": {
      display: "flex",
      flexDirection: "column",
      gap: "6px",
      fontSize: "11px",
      lineHeight: 1.45,
      color: "var(--md-sys-color-outline)",
      "& p": { margin: 0 },
    },
    "& .note": { margin: 0, fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .foot": {
      display: "flex",
      justifyContent: "flex-end",
      gap: "10px",
      padding: "14px 20px",
      borderTop: "1px solid var(--gangio-divider)",
    },
    "& .back": {
      height: "38px",
      padding: "0 14px",
      border: "none",
      borderRadius: "10px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { background: "rgba(255,255,255,0.06)" },
    },
    "& .go": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "38px",
      padding: "0 18px",
      border: "none",
      borderRadius: "10px",
      fontWeight: 800,
      color: "#fff",
      background: "linear-gradient(135deg, #7c5cff, #a855f7)",
      transition: "filter 0.14s, opacity 0.14s",
      "&:hover:not(:disabled)": { filter: "brightness(1.08)" },
      "&:disabled": { opacity: 0.45, cursor: "default" },
    },
  },
});
