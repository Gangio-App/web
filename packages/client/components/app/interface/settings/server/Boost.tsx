import { For, JSX, Show, createResource, createSignal, onMount } from "solid-js";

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
  setVanityInvite,
  UPLOAD_LIMITS,
} from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { Avatar, NameGlow } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { BoosterCelebration } from "@revolt/app/interface/BoosterCelebration";

import { ServerSettingsProps } from "../ServerSettings";

export const BOOST_BADGE = "/assets/web/boosted.webp";

/**
 * Genesis members get 2 boosts: one tap puts a free one on this server
 */
function GenesisBoost(props: {
  server: string;
  token?: string;
  onUsed: (status: BoostStatus) => void;
  onError: (message: string) => void;
}) {
  const navigate = useNavigate();
  const { closeAll } = useModals();
  const [me, { mutate }] = createResource(
    () => props.token,
    (token) =>
      fetch("/api/billing/public/me", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null) as Promise<{ active: boolean; boost_servers: (string | null)[] } | null>,
  );
  const [busy, setBusy] = createSignal(false);
  const slots = () => me()?.boost_servers ?? [];
  const free = () => slots().indexOf(null);
  const left = () => slots().filter((s) => !s).length;
  const here = () => slots().filter((s) => s === props.server).length;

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
      <GenesisRow>
        <img src="/assets/badges/genesis-tier-1.svg" alt="" />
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
            <button
              onClick={() => {
                closeAll();
                navigate("/genesis");
              }}
            >
              <Trans>See Genesis</Trans>
            </button>
          }
        >
          <Show when={left()}>
            <button class="use" disabled={busy()} onClick={use}>
              <Trans>Boost this server</Trans>
            </button>
          </Show>
        </Show>
      </GenesisRow>
    </Show>
  );
}

const GenesisRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    padding: "14px 16px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, #7C5CFF 35%, transparent)",
    "& > img": { width: "34px", height: "34px", flexShrink: 0 },
    "& .text": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
    "& strong": { fontSize: "15px", fontWeight: 700 },
    "& span": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& button": {
      flexShrink: 0,
      height: "36px",
      padding: "0 16px",
      border: "none",
      borderRadius: "10px",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      _disabled: { opacity: 0.6, cursor: "default" },
    },
    "& button.use": { color: "#fff", background: "#7C5CFF", _hover: { background: "#6c4cf0" } },
  },
});

/**
 * Server Boost page: level progress, perks per level, boosters and the boost button
 */
export function ServerBoost(props: ServerSettingsProps) {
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

  const [celebrate, setCelebrate] = createSignal(false);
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
    let made = 0;
    const me = client().user?.id;
    const firstTime = !boosterFor(me);
    const tierBefore = status()?.tier ?? 0;
    if (await act(async () => {
      const next = await donateBoost(token(), props.server.id, amount());
      const tierAfter = next.tier ?? 0;
      if (me) markBooster(me);
      setPopup({ firstTime, levelUp: tierAfter > tierBefore ? tierAfter : undefined });
      made = next.boosted ?? 0;
      if (typeof next.balance === "number") setWallet(next.balance);
      return next;
    })) {
      setThanks(true);
      setTimeout(() => setThanks(false), 2600);
      if (made) {
        setCelebrate(true);
        setTimeout(() => setCelebrate(false), 1400);
      }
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

  /** Fill of the progress bar: nodes sit at 0, 1/3, 2/3 and 1 */
  const progress = () => {
    const n = count();
    const stops = [0, ...BOOST_TIERS.map((tier) => tier.boosts)];
    for (let i = 1; i < stops.length; i++) {
      if (n < stops[i]) {
        return ((i - 1) + (n - stops[i - 1]) / (stops[i] - stops[i - 1])) / (stops.length - 1);
      }
    }
    return 1;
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

  const perks = (l: number): { icon: string; text: JSX.Element }[] =>
    [
      [
        { icon: "workspace_premium", text: t`Boosted badge on the server banner` },
        { icon: "gif_box", text: t`Animated server icon` },
        { icon: "wallpaper", text: t`Invite background` },
        { icon: "add_reaction", text: emojiPerk(BOOST_TIERS[0].emoji) },
        { icon: "upload_file", text: uploadPerk(1) },
      ],
      [
        { icon: "link", text: t`Custom invite link` },
        { icon: "sell", text: t`Server tag next to members' names` },
        { icon: "add_reaction", text: emojiPerk(BOOST_TIERS[1].emoji) },
        { icon: "upload_file", text: uploadPerk(2) },
      ],
      [
        { icon: "panorama", text: t`Animated server banner` },
        { icon: "add_reaction", text: emojiPerk(BOOST_TIERS[2].emoji) },
        { icon: "upload_file", text: uploadPerk(3) },
      ],
    ][l - 1];

  return (
    <Show when={status()} fallback={<Muted><Trans>Loading…</Trans></Muted>}>
      {(s) => (
        <Page>
          {/* Hero */}
          <Hero
            data-pop={celebrate() ? "" : undefined}
            style={props.server.bannerURL ? { "--banner": `url('${props.server.bannerURL}')` } : undefined}
          >
            <div class="bg" />
            <div class="aura" />
            <div class="head">
              <Avatar size={52} src={props.server.animatedIconURL} fallback={props.server.name} shape="rounded-square" />
              <div class="title">
                <h2>{props.server.name}</h2>
                <span class="sub">
                  <Show when={count()} fallback={<Trans>No boosts yet. Be the first!</Trans>}>
                    {countText()} · <Show when={level()} fallback={<Trans>no level yet</Trans>}>{levelTitle(level())}</Show>
                  </Show>
                </span>
              </div>
              <div class="badge">
                <img src={BOOST_BADGE} alt="" draggable={false} />
                <Show when={celebrate()}>
                  <i class="ring" />
                  <i class="ring two" />
                </Show>
              </div>
            </div>

            {/* Level progress */}
            <Progress>
              <div class="track">
                <div class="fill" style={{ width: `${progress() * 100}%` }} />
              </div>
              <div class="nodes">
                <For each={BOOST_TIERS}>
                  {(tier, i) => (
                    <div
                      class="node"
                      data-on={count() >= tier.boosts ? "" : undefined}
                      style={{ left: `${((i() + 1) / BOOST_TIERS.length) * 100}%` }}
                    >
                      <span class="dot">
                        <Show when={count() >= tier.boosts} fallback={<Symbol size={13}>lock</Symbol>}>
                          <Symbol size={14} fill>check</Symbol>
                        </Show>
                      </span>
                      <span class="lbl">{levelTitle(tier.level)}</span>
                    </div>
                  )}
                </For>
              </div>
            </Progress>

            <div class="foot">
              <span class="next">
                {nextText()}
                <Show when={s().expires}>
                  <span class="until"> · {untilText()}</span>
                </Show>
              </span>
            </div>

            {/* Community pool */}
            <Pool data-thanks={thanks() ? "" : undefined}>
              <div class="row">
                <span class="label"><Trans>Boost pool</Trans></span>
                <span class="amt">
                  <GangCoin size={14} />
                  <b>{pool().balance.toLocaleString()}</b>
                  <span>/ {pool().goal.toLocaleString()}</span>
                </span>
              </div>
              <div class="bar">
                <div class="fill" style={{ width: `${poolPct()}%` }} />
              </div>
              <div class="row">
                <span class="hint">
                  <Show when={thanks()} fallback={poolHint()}>
                    <Trans>Thanks for chipping in!</Trans>
                  </Show>
                </span>
                <Show when={wallet() !== undefined}>
                  <span class="wallet" data-short={short() ? "" : undefined}>
                    <Trans>You have</Trans>
                    <GangCoin size={13} />
                    <b>{wallet()!.toLocaleString()}</b>
                  </span>
                </Show>
              </div>
              <div class="give">
                <div class="chips">
                  <button
                    class="chip"
                    data-on={!custom() && amount() === pool().goal ? "" : undefined}
                    onClick={() => {
                      setCustom(false);
                      setAmount(pool().goal);
                      setConfirm(false);
                      setError();
                    }}
                  >
                    1 boost · {pool().goal.toLocaleString()} GC
                  </button>
                  <For each={CHIPS}>
                    {(c) => (
                      <button
                        class="chip"
                        data-on={!custom() && amount() === c ? "" : undefined}
                        onClick={() => {
                          setCustom(false);
                          setAmount(c);
                          setConfirm(false);
                          setError();
                        }}
                      >
                        {c >= 1000 ? `${c / 1000}k` : c}
                      </button>
                    )}
                  </For>
                  <Show
                    when={custom()}
                    fallback={
                      <button class="chip" onClick={() => setCustom(true)}>
                        <Trans>Custom</Trans>
                      </button>
                    }
                  >
                    <input
                      class="chip input"
                      type="number"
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
                </div>
                <Show when={short()}>
                  <button class="chip" onClick={() => { closeBoost(); goToWallet("/gang-coins"); }}>
                    Get Gang Coins
                  </button>
                </Show>
                <BoostButton data-confirm={confirm() ? "" : undefined} disabled={busy() || short()} onClick={boost}>
                  <i class="sheen" />
                  <img src={BOOST_BADGE} alt="" />
                  <Show
                    when={!short()}
                    fallback={<Trans>Not enough coins</Trans>}
                  >
                    <Show when={confirm()} fallback={<Trans>Donate</Trans>}>
                      <Trans>Tap again to confirm</Trans>
                    </Show>
                  </Show>
                  <span class="price">
                    <GangCoin size={15} /> {amount().toLocaleString()}
                  </span>
                </BoostButton>
              </div>
            </Pool>
          </Hero>

          <GenesisBoost
            server={props.server.id}
            token={token()}
            onUsed={(next) => {
              const me = client().user?.id;
              if (me) markBooster(me);
              const before = status()?.tier ?? 0;
              mutate((s) => ({ ...s!, ...next }));
              setPopup({ firstTime: false, levelUp: (next.tier ?? 0) > before ? next.tier : undefined });
              setCelebrate(true);
              setTimeout(() => setCelebrate(false), 1400);
            }}
            onError={setError}
          />

          <Show when={error()}>
            <ErrorText>{error()}</ErrorText>
          </Show>

          {/* Boosters */}
          <Show when={s().boosters.length}>
            <Block>
              <h3><Trans>Boosted by</Trans></h3>
              <Boosters>
                <For each={s().boosters}>
                  {(id, i) => {
                    const u = () => client().users.get(id);
                    const gave = () => s().contributors?.find((c) => c.user === id)?.amount;
                    return (
                      <span class="booster" style={{ "animation-delay": `${i() * 40}ms` }}>
                        <Avatar size={28} src={u()?.animatedAvatarURL} fallback={u()?.displayName} />
                        <span class="who">
                          <NameGlow userId={id}>{u()?.displayName ?? u()?.username ?? "…"}</NameGlow>
                        </span>
                        <Show when={gave()}>
                          <span class="gave">
                            <GangCoin size={12} /> {gave()!.toLocaleString()}
                          </span>
                        </Show>
                        <img class="bb" src={BOOST_BADGE} alt="" />
                      </span>
                    );
                  }}
                </For>
              </Boosters>
            </Block>
          </Show>

          {/* Levels */}
          <Block>
            <h3><Trans>Perks</Trans></h3>
            <Tiers>
              <For each={BOOST_TIERS}>
                {(tier, i) => (
                  <Tier
                    data-on={level() >= tier.level ? "" : undefined}
                    data-current={level() === tier.level ? "" : undefined}
                    style={{ "animation-delay": `${i() * 60}ms` }}
                  >
                    <div class="top">
                      <img src={BOOST_BADGE} alt="" />
                      <div>
                        <strong>{levelTitle(tier.level)}</strong>
                        <span>{boostsNeeded(tier.boosts)}</span>
                      </div>
                      <span class="state">
                        <Show when={level() >= tier.level} fallback={lockedText(tier.boosts)}>
                          <Symbol size={14} fill>check_circle</Symbol> <Trans>Unlocked</Trans>
                        </Show>
                      </span>
                    </div>
                    <ul>
                      <For each={perks(tier.level)}>
                        {(perk) => (
                          <li>
                            <Symbol size={18}>{perk.icon}</Symbol>
                            <span>{perk.text}</span>
                          </li>
                        )}
                      </For>
                    </ul>
                  </Tier>
                )}
              </For>
            </Tiers>
          </Block>

          {/* Custom invite */}
          <Show when={s().can_manage && level() >= 2}>
            <Block>
              <h3><Trans>Custom invite link</Trans></h3>
              <VanityRow>
                <span class="prefix">{base}</span>
                <input
                  value={code() ?? s().vanity ?? ""}
                  placeholder="yourname"
                  maxLength={24}
                  onInput={(e) => setCode(e.currentTarget.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                />
                <SaveButton
                  disabled={busy() || code() === undefined || code() === (s().vanity ?? "")}
                  onClick={async () => {
                    if (await act(() => setVanityInvite(token(), props.server.id, code() ?? ""))) {
                      setCode();
                      setSaved(true);
                    }
                  }}
                >
                  <Trans>Save</Trans>
                </SaveButton>
              </VanityRow>
              <Show when={saved() && s().vanity}>
                <Muted>
                  <Trans>Live at</Trans> {base}{s().vanity}
                </Muted>
              </Show>
            </Block>
          </Show>

          <Muted>
            <Trans>Anyone in the server can donate Gang Coins (1,000 minimum). Every 20,000 coins in the pool boosts the server for 30 days, and boosts stack.</Trans>
          </Muted>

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

const EMERALD = "#34d399";

const Page = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "18px",
    color: "var(--md-sys-color-on-surface)",
    animation: "gangioFadeUp 0.3s ease-out both",
  },
});

const Hero = styled("div", {
  base: {
    position: "relative",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    gap: "22px",
    padding: "22px 22px 18px",
    borderRadius: "22px",
    color: "#ecfdf5",
    background: "#08201a",
    boxShadow: "inset 0 0 0 1px rgba(52, 211, 153, 0.16), 0 20px 50px -30px rgba(16, 185, 129, 0.7)",
    "& .bg": {
      position: "absolute",
      inset: 0,
      backgroundImage: "var(--banner, none)",
      backgroundSize: "cover",
      backgroundPosition: "center",
      opacity: 0.22,
      filter: "blur(18px) saturate(1.3)",
      transform: "scale(1.15)",
    },
    "& .aura": {
      position: "absolute",
      right: "-90px",
      top: "-120px",
      width: "340px",
      height: "340px",
      borderRadius: "50%",
      background: "radial-gradient(circle, rgba(52, 211, 153, 0.32), transparent 62%)",
      animation: "gangioBob 6s ease-in-out infinite",
      pointerEvents: "none",
    },
    "& .head": { position: "relative", display: "flex", alignItems: "center", gap: "14px" },
    "& .title": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column" },
    "& .eyebrow": { fontSize: "11px", fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: EMERALD },
    "& h2": { fontSize: "22px", fontWeight: 800, letterSpacing: "-0.02em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
    "& .sub": { fontSize: "13px", color: "rgba(236, 253, 245, 0.72)" },
    "& .badge": { position: "relative", width: "64px", height: "64px", flexShrink: 0 },
    "& .badge img": {
      width: "100%",
      height: "100%",
      filter: "drop-shadow(0 8px 18px rgba(16, 185, 129, 0.55))",
      animation: "gangioBob 3.2s ease-in-out infinite",
      userSelect: "none",
    },
    "& .ring": {
      position: "absolute",
      inset: "-8px",
      borderRadius: "50%",
      border: `2px solid ${EMERALD}`,
      animation: "gangioRing 0.9s ease-out forwards",
    },
    "& .ring.two": { animationDelay: "0.25s", opacity: 0 },
    "&[data-pop] .badge": { animation: "gangioPop 0.5s ease-out" },
    "& .foot": { position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" },
    "& .next": { fontSize: "13px", fontWeight: 600, color: "rgba(236, 253, 245, 0.85)" },
    "& .until": { fontWeight: 500, color: "rgba(236, 253, 245, 0.55)" },
    "@media (prefers-reduced-motion: reduce)": { "& .badge img, & .aura": { animation: "none" } },
  },
});

const Progress = styled("div", {
  base: {
    position: "relative",
    height: "44px",
    margin: "0 10px 0 4px",
    "& .track": {
      position: "absolute",
      left: 0,
      right: 0,
      top: "9px",
      height: "6px",
      borderRadius: "999px",
      background: "rgba(255, 255, 255, 0.1)",
      overflow: "hidden",
    },
    "& .fill": {
      height: "100%",
      borderRadius: "999px",
      background: "linear-gradient(90deg, #10b981, #6ee7b7)",
      boxShadow: "0 0 12px rgba(52, 211, 153, 0.8)",
      transition: "width 0.9s cubic-bezier(.22,1,.36,1)",
    },
    "& .nodes": { position: "absolute", inset: 0 },
    "& .node": {
      position: "absolute",
      top: 0,
      transform: "translateX(-50%)",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "5px",
    },
    "& .dot": {
      display: "grid",
      placeItems: "center",
      width: "24px",
      height: "24px",
      borderRadius: "50%",
      color: "rgba(236, 253, 245, 0.55)",
      background: "#12332a",
      boxShadow: "0 0 0 3px #08201a",
      transition: "background 0.3s, color 0.3s, transform 0.3s",
    },
    "& .node[data-on] .dot": { color: "#052e22", background: EMERALD, transform: "scale(1.08)" },
    "& .lbl": { fontSize: "11px", fontWeight: 700, whiteSpace: "nowrap", color: "rgba(236, 253, 245, 0.6)" },
    "& .node[data-on] .lbl": { color: "#ecfdf5" },
  },
});

const Pool = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "14px",
    borderRadius: "16px",
    background: "rgba(255, 255, 255, 0.05)",
    boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.06)",
    backdropFilter: "blur(8px)",
    "& .row": { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" },
    "& .label": { fontSize: "11px", fontWeight: 800, letterSpacing: "0.09em", textTransform: "uppercase", color: "rgba(236, 253, 245, 0.6)" },
    "& .amt": { display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "13px", fontVariantNumeric: "tabular-nums" },
    "& .amt b": { fontWeight: 800, color: "#ecfdf5" },
    "& .amt span": { color: "rgba(236, 253, 245, 0.5)" },
    "& .bar": { height: "8px", borderRadius: "999px", background: "rgba(255, 255, 255, 0.08)", overflow: "hidden" },
    "& .fill": {
      height: "100%",
      borderRadius: "999px",
      backgroundImage: "linear-gradient(90deg, #f59e0b, #fcd34d, #f59e0b)",
      backgroundSize: "200% 100%",
      boxShadow: "0 0 10px rgba(252, 211, 77, 0.6)",
      transition: "width 0.9s cubic-bezier(.22,1,.36,1)",
      animation: "gangioShimmer 3s linear infinite",
    },
    "& .hint": { fontSize: "12px", color: "rgba(236, 253, 245, 0.62)", transition: "color 0.2s" },
    "&[data-thanks] .hint": { color: "#fcd34d", fontWeight: 700 },
    "& .wallet": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      flexShrink: 0,
      fontSize: "12px",
      color: "rgba(236, 253, 245, 0.62)",
      fontVariantNumeric: "tabular-nums",
    },
    "& .wallet b": { color: "#ecfdf5", fontWeight: 800 },
    "& .wallet[data-short] b": { color: "#fca5a5" },
    "& .give": { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap", marginTop: "4px" },
    "& .chips": { display: "flex", gap: "6px", flexWrap: "wrap" },
    "& .chip": {
      minWidth: "52px",
      height: "34px",
      padding: "0 12px",
      borderRadius: "10px",
      border: "none",
      cursor: "pointer",
      fontSize: "13px",
      fontWeight: 700,
      color: "rgba(236, 253, 245, 0.8)",
      background: "rgba(255, 255, 255, 0.07)",
      transition: "background 0.15s, color 0.15s, transform 0.15s cubic-bezier(.34,1.56,.64,1)",
      _hover: { background: "rgba(255, 255, 255, 0.12)", transform: "translateY(-1px)" },
      _active: { transform: "scale(0.95)" },
    },
    "& .chip[data-on]": { color: "#052e22", background: EMERALD },
    "& .chip.input": {
      width: "96px",
      outline: "none",
      cursor: "text",
      boxShadow: `inset 0 0 0 1.5px ${EMERALD}`,
      color: "#ecfdf5",
      fontVariantNumeric: "tabular-nums",
      MozAppearance: "textfield",
      "&::-webkit-inner-spin-button, &::-webkit-outer-spin-button": { WebkitAppearance: "none", margin: 0 },
    },
    "@media (prefers-reduced-motion: reduce)": { "& .fill": { animation: "none" } },
  },
});

const BoostButton = styled("button", {
  base: {
    position: "relative",
    overflow: "hidden",
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    height: "46px",
    padding: "0 6px 0 12px",
    borderRadius: "14px",
    border: "none",
    cursor: "pointer",
    fontWeight: 800,
    fontSize: "14px",
    color: "#064e3b",
    background: "linear-gradient(180deg, #ffffff, #ecfdf5)",
    boxShadow: "0 0 0 1px rgba(52, 211, 153, 0.35), 0 8px 26px -6px rgba(52, 211, 153, 0.65), 0 0 18px rgba(52, 211, 153, 0.25)",
    transition: "transform 0.15s cubic-bezier(.34,1.56,.64,1), box-shadow 0.2s, filter 0.15s",
    _hover: {
      transform: "translateY(-1px)",
      boxShadow: "0 0 0 1px rgba(52, 211, 153, 0.55), 0 10px 32px -6px rgba(52, 211, 153, 0.85), 0 0 26px rgba(52, 211, 153, 0.35)",
    },
    _active: { transform: "scale(0.97)" },
    _disabled: { cursor: "default", transform: "none", filter: "grayscale(0.7)", opacity: 0.55, boxShadow: "none" },
    "& > img": { width: "24px", height: "24px", filter: "drop-shadow(0 2px 4px rgba(6, 78, 59, 0.35))" },
    "& .price": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      height: "34px",
      marginLeft: "4px",
      padding: "0 10px",
      borderRadius: "10px",
      fontVariantNumeric: "tabular-nums",
      color: "#ecfdf5",
      background: "#065f46",
    },
    "& .sheen": {
      position: "absolute",
      top: 0,
      bottom: 0,
      left: 0,
      width: "30%",
      background: "linear-gradient(90deg, transparent, rgba(52, 211, 153, 0.22), transparent)",
      animation: "gangioSheen 3.6s ease-in-out infinite",
      pointerEvents: "none",
    },
    "&[data-confirm]": {
      color: "#ecfdf5",
      background: "linear-gradient(180deg, #10b981, #047857)",
      boxShadow: "0 0 0 1px rgba(110, 231, 183, 0.6), 0 8px 28px -6px rgba(16, 185, 129, 0.9)",
    },
    "&[data-confirm] .price": { color: "#064e3b", background: "#ecfdf5" },
  },
});

const Block = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    "& > h3": { fontSize: "11px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.09em", color: "var(--md-sys-color-outline)" },
  },
});

const Boosters = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px",
    "& .booster": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      padding: "4px 12px 4px 4px",
      borderRadius: "999px",
      fontSize: "13px",
      fontWeight: 600,
      background: "var(--md-sys-color-surface-container)",
      animation: "gangioFadeUp 0.3s ease-out both",
    },
    "& .booster .who": { lineHeight: 1.5 },
    "& .booster .gave": {
      display: "inline-flex",
      alignItems: "center",
      gap: "3px",
      fontSize: "11px",
      fontWeight: 700,
      fontVariantNumeric: "tabular-nums",
      color: "var(--md-sys-color-outline)",
    },
    "& .booster .bb": { width: "16px", height: "16px", filter: "drop-shadow(0 0 4px rgba(52, 211, 153, 0.6))" },
  },
});

const Tiers = styled("div", {
  base: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "10px" },
});

const Tier = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "14px",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px transparent",
    animation: "gangioFadeUp 0.35s ease-out both",
    transition: "transform 0.2s, box-shadow 0.2s, background 0.2s",
    _hover: { transform: "translateY(-2px)", background: "var(--md-sys-color-surface-container-high)" },
    "& .top": { display: "flex", alignItems: "center", gap: "10px" },
    "& .top img": { width: "30px", height: "30px", filter: "grayscale(1) opacity(0.45)", transition: "filter 0.3s" },
    "& .top > div": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column" },
    "& strong": { fontSize: "14px", fontWeight: 800, whiteSpace: "nowrap" },
    "& .top > div > span": { fontSize: "12px", color: "var(--md-sys-color-outline)", whiteSpace: "nowrap" },
    "& .state": {
      display: "inline-flex",
      alignItems: "center",
      gap: "3px",
      fontSize: "11px",
      fontWeight: 700,
      whiteSpace: "nowrap",
      color: "var(--md-sys-color-outline)",
    },
    "& ul": { display: "flex", flexDirection: "column", gap: "8px", listStyle: "none", margin: 0, padding: 0 },
    "& li": { display: "flex", alignItems: "center", gap: "9px", fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& li > span:first-child": { color: "var(--md-sys-color-outline)" },
    "&[data-on] .top img": { filter: "drop-shadow(0 3px 8px rgba(16, 185, 129, 0.5))" },
    "&[data-on] .state": { color: EMERALD },
    "&[data-on] li": { color: "var(--md-sys-color-on-surface)" },
    "&[data-on] li > span:first-child": { color: EMERALD },
    "&[data-current]": { boxShadow: `inset 0 0 0 1.5px ${EMERALD}`, background: "rgba(16, 185, 129, 0.08)" },
  },
});

const VanityRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    padding: "5px 5px 5px 14px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px transparent",
    transition: "box-shadow 0.15s",
    "&:focus-within": { boxShadow: `inset 0 0 0 1px ${EMERALD}` },
    "& .prefix": { fontSize: "13px", color: "var(--md-sys-color-outline)", whiteSpace: "nowrap" },
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      color: "inherit",
      fontSize: "14px",
      fontWeight: 700,
    },
  },
});


const SaveButton = styled("button", {
  base: {
    padding: "8px 16px",
    borderRadius: "10px",
    border: "none",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: "13px",
    color: "#052e22",
    background: EMERALD,
    transition: "transform 0.12s, opacity 0.15s",
    _active: { transform: "scale(0.96)" },
    _disabled: { opacity: 0.35, cursor: "default" },
  },
});

const ErrorText = styled("div", {
  base: { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-error)" },
});

const Muted = styled("div", {
  base: { fontSize: "12px", color: "var(--md-sys-color-outline)" },
});
