import { For, JSX, Show, Suspense, createResource, createSignal, lazy, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { useClient } from "@revolt/client";
import {
  BOOST_TIERS,
  BoostStatus,
  boostLevel,
  boosterFor,
  donateBoost,
  markBooster,
  fetchShop,
  boostStatus,
  refreshBoosts,
  refreshPerks,
  setVanityInvite,
  UPLOAD_LIMITS,
} from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { Avatar, NameGlow } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { BoosterCelebration } from "@revolt/app/interface/BoosterCelebration";

import type { Catalog } from "../../../../../src/interface/Genesis";
import { ServerSettingsProps } from "../ServerSettings";
import { SettingsCard } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";

const BoostPurchase = lazy(() =>
  import("../../../../../src/interface/Genesis").then((m) => ({ default: m.BoostPurchase })),
);
const GenesisPurchase = lazy(() =>
  import("../../../../../src/interface/Genesis").then((m) => ({ default: m.GenesisPurchase })),
);
/** The Genesis plan offered next to the free boosts */
const GENESIS_PLAN = "genesis_1m";
/** The boost sold for real money */
const BOOST_PLAN = "boost_30d";

export const BOOST_BADGE = "/assets/web/boost.svg";

/**
 * Genesis members get 2 boosts: one tap puts a free one on this server
 */
function GenesisBoost(props: {
  server: string;
  catalog?: Catalog;
  token?: string;
  onUsed: (status: BoostStatus) => void;
  onError: (message: string) => void;
}) {
  const navigate = useNavigate();
  const { closeAll } = useModals();
  const { t } = useLingui();
  const [buying, setBuying] = createSignal(false);
  const plan = () => (props.catalog?.ready ? props.catalog.plans[GENESIS_PLAN] : undefined);
  const [me, { mutate, refetch }] = createResource(
    () => props.token,
    (token) =>
      fetch("/api/billing/public/me", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null) as Promise<{
        active: boolean;
        trial_eligible?: boolean;
        boost_servers: (string | null)[];
      } | null>,
  );
  const [busy, setBusy] = createSignal(false);
  const slots = () => me()?.boost_servers ?? [];
  const free = () => slots().indexOf(null);
  const left = () => slots().filter((s) => !s).length;
  const here = () => slots().filter((s) => s === props.server).length;

  /** The button goes straight to the payment, so what it costs is said here */
  const terms = () => {
    const price = plan()!.price;
    if (!me()!.trial_eligible)
      return t`This is a subscription. You'll be charged ${price} plus any taxes today and every month until you cancel.`;
    const next = new Date();
    next.setMonth(next.getMonth() + 1);
    const date = next.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
    return t`This free month turns into a subscription. Unless you cancel before ${date}, you'll be charged ${price} plus any taxes every month until you cancel. One free month per account.`;
  };

  async function use() {
    if (free() < 0) return;
    setBusy(true);
    try {
      const res = await fetch("/api/billing/public/boost", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: props.token, slot: free(), server: props.server }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Request failed");
      mutate(data);
      props.onUsed(await boostStatus(props.token, props.server));
    } catch (e) {
      props.onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Show when={me()}>
      <Way>
        <span class="pic">
          <img src="/assets/badges/genesis-tier-1.svg" alt="" />
        </span>
        <div class="text">
          <strong>
            <Show when={me()!.active} fallback={<Trans>Get 2 free boosts with Genesis</Trans>}>
              <Show when={left()} fallback={<Trans>All your Genesis boosts are in use</Trans>}>
                {left() === 1 ? <Trans>You have 1 Genesis boost</Trans> : <Trans>You have {left()} Genesis boosts</Trans>}
              </Show>
            </Show>
          </strong>
          <span>
            <Show
              when={here()}
              fallback={<Trans>A Genesis boost counts like any boost and lasts as long as your Genesis.</Trans>}
            >
              {here() === 1 ? (
                <Trans>1 of yours is boosting this server.</Trans>
              ) : (
                <Trans>{here()} of yours are boosting this server.</Trans>
              )}
            </Show>
          </span>
        </div>
        <Show
          when={me()!.active}
          fallback={
            <Act
              type="button"
              data-main
              onClick={() => {
                if (plan()?.available) return setBuying(true);
                closeAll();
                navigate("/genesis");
              }}
            >
              <Trans>Get Genesis</Trans>
            </Act>
          }
        >
          <Show when={left()}>
            <Act type="button" data-main disabled={busy()} onClick={use}>
              <Trans>Boost this server</Trans>
            </Act>
          </Show>
        </Show>
      </Way>
      <Show when={!me()!.active && plan()?.available}>
        <Legal>
          {terms()} <Trans>Cancel any time on the Genesis page.</Trans>{" "}
          <Trans>
            By continuing you agree to the{" "}
            <a href="/terms" target="_blank" rel="noopener noreferrer">
              Terms of Service
            </a>{" "}
            and the{" "}
            <a href="/terms/paid-services" target="_blank" rel="noopener noreferrer">
              Paid Services Terms
            </a>
            . Payment is handled by Polar.
          </Trans>
        </Legal>
      </Show>
      <Show when={buying()}>
        <Suspense>
          <GenesisPurchase
            planKey={GENESIS_PLAN}
            catalog={props.catalog!}
            trial={!!me()!.trial_eligible}
            onClose={() => {
              setBuying(false);
              refetch();
            }}
            onBoost={() => {
              setBuying(false);
              refetch();
            }}
          />
        </Suspense>
      </Show>
    </Show>
  );
}

/**
 * Server Boost: how far the server is, three ways to boost it, what each level
 * unlocks and who helped. Used in server settings and in the boost window.
 */
export function ServerBoost(props: ServerSettingsProps & { onClose?: () => void }) {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const token = () => state.auth.getSession()?.token;

  const [status, { mutate }] = createResource(() =>
    boostStatus(token(), props.server.id).catch(() => null),
  );
  const [confirm, setConfirm] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const [code, setCode] = createSignal<string>();
  const [saved, setSaved] = createSignal(false);

  const [popup, setPopup] = createSignal<{ firstTime: boolean; levelUp?: number }>();

  async function act(fn: () => Promise<BoostStatus>) {
    setBusy(true);
    setError();
    setSaved(false);
    try {
      const next = await fn();
      mutate((s) => ({ ...s!, ...next }));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }

  const { closeAll: closeBoost } = useModals();
  const goToWallet = useNavigate();
  const [amount, setAmount] = createSignal(1000);
  const [custom, setCustom] = createSignal(false);
  const [thanks, setThanks] = createSignal(false);
  const CHIPS = [1000, 2500, 5000, 10000];
  const [wallet, setWallet] = createSignal<number>();
  onMount(() => {
    fetchShop(token())
      .then((p) => setWallet(p.balance))
      .catch(() => {});
  });
  const short = () => wallet() !== undefined && amount() > wallet()!;

  async function boost() {
    if (amount() < minimum()) {
      const min = minimum().toLocaleString();
      return setError(t`The minimum donation is ${min} coins`);
    }
    if (!confirm()) return setConfirm(true);
    const me = client().user?.id;
    const firstTime = !boosterFor(me);
    const tierBefore = status()?.tier ?? 0;
    if (await act(async () => {
      const next = await donateBoost(token(), props.server.id, amount());
      const tierAfter = next.tier ?? 0;
      if (me) markBooster(me);
      setPopup({ firstTime, levelUp: tierAfter > tierBefore ? tierAfter : undefined });
      if (typeof next.balance === "number") setWallet(next.balance);
      return next;
    })) {
      setThanks(true);
      setTimeout(() => setThanks(false), 2600);
    }
  }

  const base = `${window.location.host}/invite/`;
  const count = () => status()?.level ?? 0;
  const level = () => boostLevel(count());
  const next = () => BOOST_TIERS.find((tier) => count() < tier.boosts);
  const pool = () => status()?.pool ?? { balance: 0, goal: 20000, min: 1000, total: 0 };
  const minimum = () => pool().min;
  const poolPct = () => Math.min(100, (pool().balance / pool().goal) * 100);
  const poolLeft = () => Math.max(0, pool().goal - pool().balance).toLocaleString();
  const poolHint = () => {
    const left = poolLeft();
    return t`${left} more coins boost this server for 30 days`;
  };

  /** How full each level's part of the bar is, 0 to 1; coins in the pool count too */
  const part = (i: number) => {
    const from = i ? BOOST_TIERS[i - 1].boosts : 0;
    const have = count() + Math.min(pool().balance / pool().goal, 0.99);
    return Math.min(1, Math.max(0, (have - from) / (BOOST_TIERS[i].boosts - from)));
  };

  const levelTitle = (l: number) => t`Level ${l}`;
  const boostsNeeded = (n: number) => (n === 1 ? t`1 boost` : t`${n} boosts`);
  const countText = () => {
    const n = count();
    return n === 1 ? t`1 boost` : t`${n} boosts`;
  };
  const nextText = () => {
    const tier = next();
    if (!tier) return t`Max level reached. Thank you, boosters!`;
    const missing = tier.boosts - count();
    const lvl = tier.level;
    return missing === 1
      ? t`1 more boost to reach Level ${lvl}`
      : t`${missing} more boosts to reach Level ${lvl}`;
  };

  // ---------- a boost for money ----------

  const [catalog] = createResource(() =>
    fetch("/api/billing/public/catalog")
      .then((res) => (res.ok ? (res.json() as Promise<Catalog>) : undefined))
      .catch(() => undefined),
  );
  const forSale = () => (catalog()?.ready && catalog()?.plans[BOOST_PLAN]?.available ? catalog() : undefined);
  const price = () => forSale()?.plans[BOOST_PLAN].price;
  const [paying, setPaying] = createSignal(false);
  /** paid, the boost arrives once the payment partner tells our server */
  const [landing, setLanding] = createSignal<"wait" | "slow">();
  let poll: ReturnType<typeof setInterval> | undefined;
  onCleanup(() => clearInterval(poll));

  function paid() {
    setPaying(false);
    setLanding("wait");
    const had = count();
    const tierBefore = status()?.tier ?? 0;
    const me = client().user?.id;
    const firstTime = !boosterFor(me);
    let tries = 0;
    clearInterval(poll);
    poll = setInterval(async () => {
      const next = await boostStatus(token(), props.server.id).catch(() => undefined);
      if (next && next.level > had) {
        clearInterval(poll);
        setLanding();
        mutate((s) => ({ ...s!, ...next }));
        if (me) markBooster(me);
        void refreshBoosts();
        void refreshPerks(props.server.id);
        setPopup({ firstTime, levelUp: (next.tier ?? 0) > tierBefore ? next.tier : undefined });
      } else if (++tries > 40) {
        clearInterval(poll);
        setLanding("slow");
      }
    }, 1500);
  }

  const untilText = () => {
    const date = new Date(status()!.expires!).toLocaleDateString(undefined, { day: "numeric", month: "long" });
    return t`Active until ${date}`;
  };
  const emojiPerk = (n: number) => t`${n} emoji slots`;
  const uploadPerk = (l: number) => {
    const size = Math.round(UPLOAD_LIMITS[l] / 1e6);
    return t`Upload files up to ${size} MB`;
  };
  const lockedText = (n: number) => {
    const missing = n - count();
    return missing === 1 ? t`1 more boost` : t`${missing} more boosts`;
  };

  const voicePerk = (kbps: number) => t`Voice quality up to ${kbps} kbps`;
  /** What a level adds on top of the ones before it. Only list what the app really unlocks */
  const perks = (l: number): { icon: string; text: string; about: string }[] =>
    [
      [
        { icon: "gif_box", text: t`Animated server icon`, about: t`Use a moving GIF as your icon.` },
        { icon: "workspace_premium", text: t`Role icons`, about: t`Put an emoji or a picture next to a role's members.` },
        { icon: "graphic_eq", text: voicePerk(96), about: t`Clearer sound in this server's voice channels.` },
        { icon: "screen_share", text: t`Screen share in 1080p 60 FPS`, about: t`For everyone in this server's voice channels.` },
        { icon: "wallpaper", text: t`Invite background`, about: t`Your own picture behind the server invite.` },
        { icon: "add_reaction", text: emojiPerk(BOOST_TIERS[0].emoji), about: t`Room for more custom emoji.` },
        { icon: "upload_file", text: uploadPerk(1), about: t`Members with a higher limit keep theirs.` },
        { icon: "verified", text: t`Boosted badge on the server banner`, about: t`Shows visitors this server is boosted.` },
      ],
      [
        { icon: "link", text: t`Custom invite link`, about: t`Pick a short link that's easy to remember.` },
        { icon: "sell", text: t`Server tag next to members' names`, about: t`Members can wear it anywhere on Gangio.` },
        { icon: "graphic_eq", text: voicePerk(128), about: t`Clearer sound in this server's voice channels.` },
        { icon: "videocam", text: t`1080p camera and 1440p screen share`, about: t`For everyone in this server's voice channels.` },
        { icon: "add_reaction", text: emojiPerk(BOOST_TIERS[1].emoji), about: t`Room for more custom emoji.` },
        { icon: "upload_file", text: uploadPerk(2), about: t`Members with a higher limit keep theirs.` },
      ],
      [
        { icon: "panorama", text: t`Animated server banner`, about: t`Use a moving GIF as your banner.` },
        { icon: "palette", text: t`Animated gradient role colours`, about: t`Give a role two colours that move.` },
        { icon: "graphic_eq", text: voicePerk(192), about: t`Our best sound, great for music.` },
        { icon: "videocam", text: t`Camera in 1080p 60 FPS`, about: t`For everyone in this server's voice channels.` },
        { icon: "add_reaction", text: emojiPerk(BOOST_TIERS[2].emoji), about: t`Room for more custom emoji.` },
        { icon: "upload_file", text: uploadPerk(3), about: t`Members with a higher limit keep theirs.` },
      ],
    ][l - 1];
  const buyText = () => {
    const cost = price();
    return t`Boost for ${cost}`;
  };

  return (
    <Show when={status()} fallback={<Muted><Trans>Loading…</Trans></Muted>}>
      {(s) => (
        <Page>
          <Head>
            <div class="art" style={props.server.bannerURL ? { "background-image": `url('${props.server.bannerURL}')` } : undefined} />
            <Show when={props.onClose}>
              <button type="button" class="x" aria-label={t`Close`} onClick={() => props.onClose!()}>
                <Symbol size={20}>close</Symbol>
              </button>
            </Show>
            <div class="who">
              <Avatar size={64} src={props.server.animatedIconURL} fallback={props.server.name} shape="rounded-square" />
              <div class="name">
                <h2>{props.server.name}</h2>
                <span>
                  <Show when={count()} fallback={<Trans>No boosts yet. Be the first!</Trans>}>
                    {countText()} · <Show when={level()} fallback={<Trans>no level yet</Trans>}>{levelTitle(level())}</Show>
                  </Show>
                </span>
              </div>
              <Show when={level()}>
                <img class="gem" src={`/assets/web/boost-${level()}.svg`} alt="" draggable={false} />
              </Show>
            </div>
            <p class="next">
              {nextText()}
              <Show when={s().expires}> · {untilText()}</Show>
            </p>
          </Head>

          <Show when={error()}>
            <ErrorText role="alert">{error()}</ErrorText>
          </Show>

          <Wrap>
          <Cols>
          <div class="side">
          <Show when={forSale()}>
            <Buy>
              <Show
                when={landing()}
                fallback={
                  <>
                    <div class="pitch">
                      <strong><img src={BOOST_BADGE} alt="" /> <Trans>Boost this server now</Trans></strong>
                      <span><Trans>One boost for 30 days. Everyone here gets the perks.</Trans></span>
                    </div>
                    <button type="button" class="gangio-trial" data-big onClick={() => setPaying(true)}>
                      {buyText()}
                      <span>
                        <Symbol size={20}>arrow_forward</Symbol>
                      </span>
                    </button>
                    <p>
                      <Trans>
                        Paid once, it doesn't renew. Taxes may be added. The boost starts right away, so you lose the
                        right to withdraw once it's active, except as the refund policy allows.
                      </Trans>{" "}
                      <Trans>
                        By continuing you agree to the{" "}
                        <a href="/terms" target="_blank" rel="noopener noreferrer">
                          Terms of Service
                        </a>{" "}
                        and the{" "}
                        <a href="/terms/paid-services" target="_blank" rel="noopener noreferrer">
                          Paid Services Terms
                        </a>
                        . Payment is handled by Polar.
                      </Trans>
                    </p>
                    <Show when={catalog()?.mode === "sandbox"}>
                      <p class="test"><Trans>Test mode: no real money is charged</Trans></p>
                    </Show>
                  </>
                }
              >
                <div class="pitch" role="status">
                  <strong><Trans>Thank you! Your boost is on its way</Trans></strong>
                  <span>
                    <Show when={landing() === "slow"} fallback={<Trans>This takes a few seconds.</Trans>}>
                      <Trans>It's taking longer than usual. It will show up here by itself, you don't need to pay again.</Trans>
                    </Show>
                  </span>
                </div>
              </Show>
            </Buy>
          </Show>

          <SettingsSection id="boost-ways" title={forSale() ? <Trans>Other ways to boost</Trans> : <Trans>Ways to boost</Trans>}>
            <SettingsCard>
              <GenesisBoost
                server={props.server.id}
                catalog={catalog()}
                token={token()}
                onUsed={(next) => {
                  const me = client().user?.id;
                  const firstTime = !boosterFor(me);
                  if (me) markBooster(me);
                  const before = status()?.tier ?? 0;
                  mutate((s) => ({ ...s!, ...next }));
                  setPopup({ firstTime, levelUp: (next.tier ?? 0) > before ? next.tier : undefined });
                }}
                onError={setError}
              />
              <Way>
                <span class="pic"><GangCoin size={24} /></span>
                <div class="text">
                  <strong><Trans>Chip in with Gang Coins</Trans></strong>
                  <span>
                    <Show when={thanks()} fallback={poolHint()}>
                      <Trans>Thanks for chipping in!</Trans>
                    </Show>
                  </span>
                </div>
                <div class="more">
                  <div class="fill">
                    <div class="bar"><i style={{ width: `${poolPct()}%` }} /></div>
                <span class="num">
                      {pool().balance.toLocaleString()} <i>/ {pool().goal.toLocaleString()}</i>
                    </span>
                  </div>
                  <div class="give">
                    <For each={[...CHIPS, pool().goal]}>
                      {(c) => (
                        <button
                          type="button"
                          class="chip"
                          data-on={!custom() && amount() === c ? "" : undefined}
                          onClick={() => {
                            setCustom(false);
                            setAmount(c);
                            setConfirm(false);
                            setError();
                          }}
                        >
                          {c.toLocaleString()}
                        </button>
                      )}
                    </For>
                    <Show
                      when={custom()}
                      fallback={
                        <button type="button" class="chip words" onClick={() => setCustom(true)}>
                          <Trans>Custom</Trans>
                        </button>
                      }
                    >
                      <input
                        class="chip"
                        type="number"
                        aria-label={t`Custom`}
                        min={minimum()}
                        step={500}
                        value={amount()}
                        ref={(el) => setTimeout(() => el.focus())}
                        onInput={(e) => {
                          setAmount(Math.floor(Number(e.currentTarget.value) || 0));
                          setConfirm(false);
                          setError();
                        }}
                      />
                    </Show>
                    <Act
                      type="button"
                      data-main
                      data-confirm={confirm() ? "" : undefined}
                      disabled={busy()}
                      onClick={() => {
                        if (!short()) return boost();
                        closeBoost();
                        goToWallet("/gang-coins/buy");
                      }}
                    >
                      <Show when={!short()} fallback={<Trans>Buy Gang Coins</Trans>}>
                        <Show when={confirm()} fallback={<Trans>Donate</Trans>}>
                          <Trans>Tap again to confirm</Trans>
                        </Show>
                      </Show>
                    </Act>
                  </div>
                  <Show when={wallet() !== undefined}>
                    <small data-short={short() ? "" : undefined}>
                      <Trans>You have</Trans> <GangCoin size={13} /> <b>{wallet()!.toLocaleString()}</b>
                    </small>
                  </Show>
                </div>
              </Way>
            </SettingsCard>
          </SettingsSection>

          <Show when={s().boosters.length}>
            <SettingsSection id="boost-people" title={<Trans>Boosted by</Trans>}>
              <People>
                <For each={s().boosters}>
                  {(id) => {
                    const u = () => client().users.get(id);
                    const gave = () => s().contributors?.find((c) => c.user === id)?.amount;
                    return (
                      <span class="one">
                        <Avatar size={28} src={u()?.animatedAvatarURL} fallback={u()?.displayName} />
                        <NameGlow userId={id}>{u()?.displayName ?? u()?.username ?? "…"}</NameGlow>
                        <Show when={gave()}>
                          <small>
                            <GangCoin size={12} /> {gave()!.toLocaleString()}
                          </small>
                        </Show>
                      </span>
                    );
                  }}
                </For>
              </People>
            </SettingsSection>
          </Show>

          </div>

          <div class="main">
          <SettingsSection id="boost-perks" title={<Trans>What each level unlocks</Trans>}>
            <Ladder>
              <For each={BOOST_TIERS}>
                {(tier, i) => (
                  <li
                    data-on={count() >= tier.boosts ? "" : undefined}
                    data-here={level() === tier.level ? "" : undefined}
                  >
                    <div class="rail">
                      <img src={`/assets/web/boost-${tier.level}.svg`} alt="" draggable={false} />
                      <Show when={i() + 1 < BOOST_TIERS.length}>
                        <div class="line">
                          <i style={{ transform: `scaleY(${part(i() + 1)})` }} />
                        </div>
                      </Show>
                    </div>
                    <div class="stop">
                      <div class="top">
                        <div>
                          <strong>{levelTitle(tier.level)}</strong>
                          <span>{boostsNeeded(tier.boosts)}</span>
                        </div>
                        <Show when={level() === tier.level} fallback={<Show when={count() < tier.boosts}><em>{lockedText(tier.boosts)}</em></Show>}>
                          <em class="here"><Trans>Current level</Trans></em>
                        </Show>
                      </div>
                      <Show when={i()}>
                        <p class="plus">
                          <Trans>Everything from the level before, plus:</Trans>
                        </p>
                      </Show>
                      <ul>
                        <For each={perks(tier.level)}>
                          {(perk) => (
                            <li>
                              <span class="ic">
                                <Symbol size={20} fill>{perk.icon}</Symbol>
                              </span>
                              <span class="what">
                                <b>{perk.text}</b>
                                <small>{perk.about}</small>
                              </span>
                            </li>
                          )}
                        </For>
                      </ul>
                    </div>
                  </li>
                )}
              </For>
            </Ladder>
          </SettingsSection>

          <Show when={s().can_manage && level() >= 2}>
            <SettingsSection id="boost-invite" title={<Trans>Custom invite link</Trans>}>
              <Vanity>
                <span>{base}</span>
                <input
                  value={code() ?? s().vanity ?? ""}
                  placeholder="yourname"
                  aria-label={t`Custom invite link`}
                  maxLength={24}
                  onInput={(e) => setCode(e.currentTarget.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                />
                <Act
                  type="button"
                  data-main
                  disabled={busy() || code() === undefined || code() === (s().vanity ?? "")}
                  onClick={async () => {
                    if (await act(() => setVanityInvite(token(), props.server.id, code() ?? ""))) {
                      setCode();
                      setSaved(true);
                    }
                  }}
                >
                  <Trans>Save</Trans>
                </Act>
              </Vanity>
              <Show when={saved() && s().vanity}>
                <Muted>
                  <Trans>Live at</Trans> {base}{s().vanity}
                </Muted>
              </Show>
            </SettingsSection>
          </Show>

          </div>
          </Cols>
          </Wrap>

          <Show when={paying() && forSale()}>
            <Suspense>
              <BoostPurchase
                catalog={forSale()!}
                planKey={BOOST_PLAN}
                server={props.server.id}
                onClose={() => setPaying(false)}
                onPaid={paid}
              />
            </Suspense>
          </Show>

          <Show when={popup()}>
            {(p) => (
              <BoosterCelebration
                serverName={props.server.name}
                firstTime={p().firstTime}
                levelUp={p().levelUp}
                onClose={() => setPopup()}
              />
            )}
          </Show>
        </Page>
      )}
    </Show>
  );
}

const Page = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "22px",
    color: "var(--md-sys-color-on-surface)",
  },
});

/** Measures the room there is: the settings page is narrower than the window */
const Wrap = styled("div", { base: { containerType: "inline-size" } });

const Cols = styled("div", {
  base: {
    display: "grid",
    gap: "22px",
    "& > div": { display: "flex", flexDirection: "column", gap: "22px", minWidth: 0 },
    "& section[data-section]": { margin: "0 !important", padding: "0 !important", border: "none !important" },
    "& section[data-section] h2": { fontSize: "16px !important", fontWeight: "800 !important" },
    "@container (min-width: 800px)": {
      gridTemplateColumns: "minmax(0, 1fr) 350px",
      alignItems: "start",
      "& > .side": { gridColumn: "2 / 3", gridRow: "1 / 2" },
      "& > .main": { gridColumn: "1 / 2", gridRow: "1 / 2" },
    },
  },
});

const Head = styled("header", {
  base: {
    position: "relative",
    overflow: "hidden",
    padding: "76px 20px 18px",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 5%, transparent)",
    "& .art": {
      position: "absolute",
      inset: "0 0 auto",
      height: "108px",
      background: "#30294e center / cover no-repeat",
    },
    "& .x": {
      position: "absolute",
      top: "12px",
      right: "12px",
      zIndex: 1,
      display: "grid",
      placeItems: "center",
      width: "34px",
      height: "34px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      color: "#fff",
      background: "rgba(0, 0, 0, 0.5)",
      _hover: { background: "rgba(0, 0, 0, 0.7)" },
    },
    "& .who": { position: "relative", display: "flex", alignItems: "flex-end", gap: "14px" },
    "& .who > :first-child": {
      flexShrink: 0,
      borderRadius: "18px",
      boxShadow: "0 0 0 5px var(--md-sys-color-surface-container)",
      background: "var(--md-sys-color-surface-container)",
    },
    "& .name": { flex: 1, minWidth: 0, display: "grid", gap: "2px" },
    "& h2": { margin: 0, fontSize: "20px", fontWeight: 800, lineHeight: 1.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .name span": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .gem": { width: "56px", height: "56px", flexShrink: 0, userSelect: "none" },
    "& .next": { margin: "14px 0 0", fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Buy = styled("section", {
  base: {
    display: "grid",
    gap: "14px",
    padding: "18px 20px",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, #7C5CFF 45%, transparent)",
    "& .pitch": { display: "grid", gap: "3px" },
    "& strong": { display: "flex", alignItems: "center", gap: "8px", fontSize: "17px", fontWeight: 800 },
    "& strong img": { width: "24px", height: "24px" },
    "& .pitch span": { fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& p": { margin: 0, fontSize: "11.5px", lineHeight: 1.45, color: "var(--md-sys-color-on-surface-variant)" },
    "& p a": { color: "var(--md-sys-color-on-surface)", textDecoration: "underline" },
    "& p.test": { fontWeight: 700 },
  },
});

/** One way to boost, drawn like a settings row */
const Way = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "12px 14px",
    padding: "14px 16px",
    "& .pic": {
      display: "grid",
      placeItems: "center",
      flexShrink: 0,
      width: "38px",
      height: "38px",
      borderRadius: "12px",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .pic img": { width: "24px", height: "24px" },
    "& .text": { flex: "1 1 180px", minWidth: 0, display: "grid", gap: "3px" },
    "& .text strong": { fontSize: "14px", fontWeight: 700 },
    "& .text span": { fontSize: "12.5px", lineHeight: 1.45, color: "var(--md-sys-color-on-surface-variant)" },
    "& .num": { fontFamily: "var(--fonts-monospace, monospace)", fontSize: "13px", fontWeight: 600 },
    "& .num i": { fontStyle: "normal", color: "var(--md-sys-color-outline)" },
    "& .more": { flex: "1 1 100%", display: "grid", gap: "12px" },
    "& .fill": { display: "flex", alignItems: "center", gap: "12px" },
    // beside the levels, and on phones, the button takes a line of its own
    "@container (min-width: 800px)": { "& > button": { flexBasis: "100%" } },
    "@container (max-width: 460px)": { "& > button": { flexBasis: "100%" } },
    "& .bar": { flex: 1, height: "6px", borderRadius: "3px", overflow: "hidden", background: "var(--md-sys-color-surface-container-highest)" },
    "& .bar i": { display: "block", height: "100%", borderRadius: "inherit", background: "#7C5CFF", transition: "width 0.7s cubic-bezier(.23, 1, .32, 1)" },
    "& .give": { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" },
    "& .chip": {
      height: "36px",
      padding: "0 12px",
      border: "none",
      borderRadius: "10px",
      outline: "none",
      cursor: "pointer",
      fontFamily: "var(--fonts-monospace, monospace)",
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
      _focusVisible: { boxShadow: "inset 0 0 0 2px #7C5CFF" },
    },
    "& .chip.words": { fontFamily: "inherit" },
    "& .chip[data-on]": { color: "var(--md-sys-color-on-surface)", boxShadow: "inset 0 0 0 2px #7C5CFF" },
    "& input.chip": { width: "104px", cursor: "text", color: "var(--md-sys-color-on-surface)", boxShadow: "inset 0 0 0 2px #7C5CFF" },
    "& .give > :last-child": { marginLeft: "auto" },
    "& small": { display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& small b": { fontFamily: "var(--fonts-monospace, monospace)", color: "var(--md-sys-color-on-surface)" },
    "& small[data-short] b": { color: "var(--md-sys-color-error)" },
  },
});

const Act = styled("button", {
  base: {
    flexShrink: 0,
    height: "36px",
    padding: "0 16px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "13.5px",
    fontWeight: 700,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-highest)",
    transition: "filter 0.12s",
    _hover: { filter: "brightness(1.1)" },
    _focusVisible: { outline: "2px solid #7C5CFF", outlineOffset: "2px" },
    "&[data-main]": { color: "#fff", background: "#7C5CFF" },
    "&[data-main][data-confirm]": { background: "#10b981" },
    _disabled: { opacity: 0.5, cursor: "default", filter: "none" },
  },
});

/** The levels as an elevator: one stop per level, the rail fills as boosts come in */
const Ladder = styled("ol", {
  base: {
    margin: 0,
    padding: "18px 18px 4px",
    listStyle: "none",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 5%, transparent)",
    "& > li": { display: "flex", gap: "16px" },
    "& .rail": { display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0, width: "48px" },
    "& .rail img": { width: "48px", height: "48px", userSelect: "none" },
    "& > li:not([data-on]) .rail img": { filter: "grayscale(1)", opacity: 0.45 },
    "& .line": {
      flex: 1,
      width: "4px",
      margin: "8px 0",
      borderRadius: "2px",
      overflow: "hidden",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .line i": {
      display: "block",
      height: "100%",
      borderRadius: "inherit",
      background: "#7C5CFF",
      transformOrigin: "center top",
      transition: "transform 0.7s cubic-bezier(.23, 1, .32, 1)",
    },
    "& .stop": { flex: 1, minWidth: 0, paddingBottom: "24px" },
    "& > li:last-child .stop": { paddingBottom: "14px" },
    "& .top": { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", minHeight: "48px" },
    "& .top > div": { display: "grid", gap: "1px" },
    "& strong": { fontSize: "16px", fontWeight: 800, lineHeight: 1.25 },
    "& .top span": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& em": { flexShrink: 0, fontStyle: "normal", fontSize: "12px", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
    "& em.here": { padding: "4px 9px", borderRadius: "8px", fontWeight: 700, color: "#fff", background: "#7C5CFF" },
    "& ul": {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))",
      gap: "14px 16px",
      margin: "12px 0 0",
      padding: 0,
      listStyle: "none",
    },
    "& ul li": { display: "flex", alignItems: "flex-start", gap: "11px" },
    "& .what": { display: "grid", gap: "2px", minWidth: 0 },
    "& .what b": { fontSize: "13.5px", fontWeight: 700, lineHeight: 1.3 },
    "& .what small": { fontSize: "12px", lineHeight: 1.4, color: "var(--md-sys-color-on-surface-variant)" },
    "& .plus": { margin: "6px 0 0", fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .ic": {
      display: "grid",
      placeItems: "center",
      flexShrink: 0,
      width: "36px",
      height: "36px",
      borderRadius: "11px",
      color: "#fff",
      background: "#7C5CFF",
    },
    "& > li:not([data-on]) ul li": { color: "var(--md-sys-color-on-surface-variant)" },
    "& > li:not([data-on]) .ic": { color: "var(--md-sys-color-on-surface-variant)", background: "var(--md-sys-color-surface-container-highest)" },
  },
});

const People = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    "& .one": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      padding: "6px 12px 6px 6px",
      borderRadius: "10px",
      fontSize: "13.5px",
      fontWeight: 600,
      background: "var(--md-sys-color-surface-container)",
    },
    "& small": { display: "inline-flex", alignItems: "center", gap: "4px", fontFamily: "var(--fonts-monospace, monospace)", fontSize: "12px", color: "var(--md-sys-color-outline)" },
  },
});

const Vanity = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    padding: "5px 5px 5px 14px",
    borderRadius: "12px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    "&:focus-within": { boxShadow: "inset 0 0 0 2px #7C5CFF" },
    "& > span": { fontSize: "13px", color: "var(--md-sys-color-outline)", whiteSpace: "nowrap" },
    "& input": { flex: 1, minWidth: 0, border: "none", outline: "none", font: "inherit", fontSize: "14px", fontWeight: 700, color: "inherit", background: "transparent" },
  },
});

const ErrorText = styled("div", {
  base: { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-error)" },
});

const Legal = styled("p", {
  base: {
    margin: 0,
    // belongs to the row above it, so no line between them
    borderTop: "none !important",
    padding: "0 16px 14px",
    fontSize: "12px",
    lineHeight: 1.5,
    color: "var(--md-sys-color-outline)",
    "& a": { color: "inherit", textDecoration: "underline" },
  },
});

const Muted = styled("div", {
  base: { fontSize: "12.5px", color: "var(--md-sys-color-outline)" },
});
