import { For, Match, Show, Switch, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  NameStyle,
  ShopItem,
  boostFor,
  boostPricing,
  boostServer,
  ShopProfile,
  fetchShop,
  refreshFrames,
  refreshNames,
  setLocalFrame,
  setLocalNameStyle,
  shopBuy,
  shopCheckin,
  shopEquip,
  shopNameColor,
} from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Avatar, Header, StyledName, main } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { GangCoin as Coin } from "@revolt/app/interface/GangCoin";
import { ShopButton } from "@revolt/app/interface/ShopButton";

import { HeaderIcon } from "./common/CommonHeader";

/**
 * Gang Shop: spend Gang Coins on avatar frames
 */
export function Shop() {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const { openModal } = useModals();
  const token = () => state.auth.getSession()?.token;

  const [busy, setBusy] = createSignal<string>();
  const [toast, setToast] = createSignal<{ text: string; error?: boolean }>();
  const [profile, { mutate }] = createResource(() => fetchShop(token()));

  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  function say(text: string, error = false) {
    setToast({ text, error });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => setToast(undefined), 3500);
  }

  async function run(key: string, fn: () => Promise<ShopProfile>, ok?: (p: ShopProfile) => string) {
    setBusy(key);
    try {
      const next = await fn();
      mutate(next);
      const me = client().user?.id;
      if (me) {
        const item = next.items.find((i) => i.id === next.equipped);
        setLocalFrame(me, item?.image ?? undefined);
        setLocalNameStyle(me, nameStyleOf(next));
      }
      refreshFrames();
      refreshNames();
      if (ok) say(ok(next));
    } catch (e) {
      say((e as Error).message, true);
    } finally {
      setBusy(undefined);
    }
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
  const myName = () => client().user?.displayName ?? client().user?.username ?? "Gangio";
  const ofType = (p: ShopProfile, type: ShopItem["type"]) =>
    p.items.filter((i) => i.type === type);
  const [boostConfirm, setBoostConfirm] = createSignal<string>();
  async function boost(serverId: string) {
    if (boostConfirm() !== serverId) return setBoostConfirm(serverId);
    setBoostConfirm();
    setBusy("boost:" + serverId);
    try {
      await boostServer(token(), serverId);
      mutate(await fetchShop(token()));
      say(t`Server boosted! Thanks for supporting it.`);
    } catch (e) {
      say((e as Error).message, true);
    } finally {
      setBusy(undefined);
    }
  }
  const boostLevelText = (level: number) => (level === 1 ? t`1 boost` : t`${level} boosts`);
  const boostIntro = () => {
    const price = boostPricing().price.toLocaleString();
    const days = boostPricing().days;
    return t`${price} coins boosts a server for ${days} days: custom invite link, 250 emoji slots and an animated icon.`;
  };
  const myServers = () =>
    client()
      .servers.toList()
      .sort((a, b) => (boostFor(b.id)?.level ?? 0) - (boostFor(a.id)?.level ?? 0));

  const boughtNameText = (name: string) => t`You got ${name}! It's on your name now.`;

  const rarityLabel = (r: ShopItem["rarity"]) =>
    ({ common: t`Common`, rare: t`Rare`, epic: t`Epic`, legendary: t`Legendary` })[r];

  const todayText = (p: ShopProfile) => {
    const chat = `${p.today.chat}/${p.rules.chat_daily_cap}`;
    const voice = `${p.today.voice}/${p.rules.voice_daily_cap}`;
    return t`Today: ${chat} from chatting · ${voice} from voice`;
  };
  const streakText = (p: ShopProfile) => {
    const streak = p.streak;
    return t`${streak} day streak`;
  };
  const checkinText = (p: ShopProfile) => {
    const next = p.next_checkin;
    return t`Daily check-in +${next}`;
  };
  const checkinDone = (p: ShopProfile) => {
    const coins = p.coins ?? 0;
    return t`+${coins} Gang Coins! See you tomorrow.`;
  };
  const equippedText = (name: string) => t`${name} equipped!`;
  const boughtText = (name: string) => t`You got ${name}! It's on your avatar now.`;
  const earnCheckin = (p: ShopProfile) => {
    const bonus = p.rules.checkin_week_bonus;
    return t`Bigger every day you keep your streak, +${bonus} bonus every 7th day`;
  };
  const earnChat = (p: ShopProfile) => {
    const cap = p.rules.chat_daily_cap;
    return t`1 coin per active minute, up to ${cap} a day`;
  };
  const earnVoice = (p: ShopProfile) => {
    const minutes = p.rules.voice_secs_per_coin / 60;
    const vcap = p.rules.voice_daily_cap;
    return t`1 coin every ${minutes} minutes, up to ${vcap} a day`;
  };
  const earnInvite = (p: ShopProfile) => {
    const reward = p.rules.referral;
    return t`+${reward} for every friend who joins and verifies their email`;
  };

  const milestoneLabel = (key: string) =>
    ({
      avatar: t`Set a profile picture`,
      bio: t`Write a bio`,
      spotify: t`Connect Spotify`,
      steam: t`Connect Steam`,
      first_server: t`Create your first server`,
      official: t`Join the Gangio Official Server`,
      first1k: t`First 1K users welcome bonus`,
    })[key] ?? key;

  return (
    <Base>
      <Header placement="primary">
        <HeaderIcon>
          <Symbol>storefront</Symbol>
        </HeaderIcon>
        <Trans>Gang Shop</Trans>
      </Header>

      <main class={main()}>
        <Scroll>
          <Show when={profile()} fallback={<Loading><Trans>Loading the shop…</Trans></Loading>}>
            {(p) => (
              <>
                {/* Wallet hero */}
                <Hero>
                  <div>
                    <HeroLabel><Trans>Your Gang Coins</Trans></HeroLabel>
                    <Balance>
                      <Coin size={34} />
                      {p().balance.toLocaleString()}
                    </Balance>
                    <HeroSub>{todayText(p())}</HeroSub>
                  </div>
                  <CheckinBox>
                    <Streak>
                      <Symbol size={18}>local_fire_department</Symbol>
                      {streakText(p())}
                    </Streak>
                    <ShopButton
                      kind="equip"
                      disabled={!p().can_checkin || busy() === "checkin"}
                      onClick={() => run("checkin", () => shopCheckin(token()), checkinDone)}
                    >
                      <Show when={p().can_checkin} fallback={<Trans>Come back tomorrow</Trans>}>
                        <Coin size={18} /> {checkinText(p())}
                      </Show>
                    </ShopButton>
                  </CheckinBox>
                </Hero>

                <Show when={toast()}>
                  {(m) => <Toast data-error={m().error ? "" : undefined}>{m().text}</Toast>}
                </Show>

                {/* Frames */}
                <SectionTitle><Trans>Avatar frames</Trans></SectionTitle>
                <Grid>
                  <For each={ofType(p(), "frame")}>
                    {(item) => {
                      const owned = () => p().owned.includes(item.id);
                      const equipped = () => p().equipped === item.id;
                      const affordable = () => p().balance >= item.price;
                      return (
                        <Card data-equipped={equipped() ? "" : undefined}>
                          <RarityChip class={rarity({ r: item.rarity })}>{rarityLabel(item.rarity)}</RarityChip>
                          <Preview>
                            <Avatar
                              size={84}
                              src={client().user?.animatedAvatarURL}
                              fallback={client().user?.displayName}
                              frame={item.image}
                            />
                          </Preview>
                          <ItemName>{item.name}</ItemName>
                          <Switch>
                            <Match when={equipped()}>
                              <ShopButton
                                kind="equipped"
                                disabled={busy() === item.id}
                                onClick={() => run(item.id, () => shopEquip(token(), null), () => t`Frame removed`)}
                              >
                                <span class="idle">✓ <Trans>Equipped</Trans></span>
                                <span class="hover"><Trans>Remove</Trans></span>
                              </ShopButton>
                            </Match>
                            <Match when={owned()}>
                              <ShopButton
                                kind="equip"
                                disabled={busy() === item.id}
                                onClick={() => run(item.id, () => shopEquip(token(), item.id), () => equippedText(item.name))}
                              >
                                <Trans>Equip</Trans>
                              </ShopButton>
                            </Match>
                            <Match when={!owned()}>
                              <ShopButton
                                kind={affordable() ? "buy" : "locked"}
                                disabled={!affordable() || busy() === item.id}
                                onClick={() => run(item.id, () => shopBuy(token(), item.id), () => boughtText(item.name))}
                              >
                                <Coin size={18} /> {item.price.toLocaleString()}
                              </ShopButton>
                            </Match>
                          </Switch>
                        </Card>
                      );
                    }}
                  </For>
                </Grid>

                {/* Name styles */}
                <SectionTitle><Trans>Name styles</Trans></SectionTitle>
                <NameHero>
                  <span class="label"><Trans>How your name looks</Trans></span>
                  <span class="name">
                    <StyledName style={nameStyleOf(p())}>{myName()}</StyledName>
                  </span>
                </NameHero>

                {(() => {
                  const NameCard = (props: { item: ShopItem; preview: NameStyle }) => {
                    const item = props.item;
                    const slotId = () =>
                      item.type === "name_effect" ? p().name_style.effect : p().name_style.font;
                    const owned = () => p().owned.includes(item.id);
                    const equipped = () => slotId() === item.id;
                    const affordable = () => p().balance >= item.price;
                    return (
                      <Card data-equipped={equipped() ? "" : undefined}>
                        <RarityChip class={rarity({ r: item.rarity })}>{rarityLabel(item.rarity)}</RarityChip>
                        <NamePreview>
                          <StyledName style={props.preview}>{myName()}</StyledName>
                        </NamePreview>
                        <ItemName>{item.name}</ItemName>
                        <Switch>
                          <Match when={equipped()}>
                            <ShopButton
                              kind="equipped"
                              disabled={busy() === item.id}
                              onClick={() => run(item.id, () => shopEquip(token(), null, item.type), () => t`Name style removed`)}
                            >
                              <span class="idle">✓ <Trans>Equipped</Trans></span>
                              <span class="hover"><Trans>Remove</Trans></span>
                            </ShopButton>
                          </Match>
                          <Match when={owned()}>
                            <ShopButton
                              kind="equip"
                              disabled={busy() === item.id}
                              onClick={() => run(item.id, () => shopEquip(token(), item.id), () => equippedText(item.name))}
                            >
                              <Trans>Equip</Trans>
                            </ShopButton>
                          </Match>
                          <Match when={!owned()}>
                            <ShopButton
                              kind={affordable() ? "buy" : "locked"}
                              disabled={!affordable() || busy() === item.id}
                              onClick={() => run(item.id, () => shopBuy(token(), item.id), () => boughtNameText(item.name))}
                            >
                              <Coin size={18} /> {item.price.toLocaleString()}
                            </ShopButton>
                          </Match>
                        </Switch>
                      </Card>
                    );
                  };

                  const colorItem = () => ofType(p(), "name_color")[0];
                  const ownsColor = () => !!colorItem() && p().owned.includes(colorItem()!.id);
                  let colorTimer: ReturnType<typeof setTimeout> | undefined;
                  const [draft, setDraft] = createSignal<string>();
                  const shownColor = () => draft() ?? p().name_style.color ?? "#e11d48";

                  return (
                    <>
                      <SubTitle><Trans>Effects</Trans></SubTitle>
                      <Grid>
                        <For each={ofType(p(), "name_effect")}>
                          {(item) => (
                            <NameCard item={item} preview={nameStyleOf(p(), { effect: item.style as never })} />
                          )}
                        </For>
                      </Grid>

                      <SubTitle><Trans>Fonts</Trans></SubTitle>
                      <Grid>
                        <For each={ofType(p(), "name_font")}>
                          {(item) => (
                            <NameCard item={item} preview={nameStyleOf(p(), { font: item.style as never })} />
                          )}
                        </For>
                      </Grid>

                      <Show when={colorItem()}>
                        {(item) => (
                          <>
                            <SubTitle><Trans>Colour</Trans></SubTitle>
                            <ColorRow>
                              <div class="text">
                                <strong>{item().name}</strong>
                                <span>
                                  <Trans>Pick any colour for Crimson Glow and Neon Pulse, or use it on its own.</Trans>
                                </span>
                              </div>
                              <Show
                                when={ownsColor()}
                                fallback={
                                  <ShopButton
                                    kind={p().balance >= item().price ? "buy" : "locked"}
                                    disabled={p().balance < item().price || busy() === item().id}
                                    onClick={() => run(item().id, () => shopBuy(token(), item().id), () => boughtNameText(item().name))}
                                  >
                                    <Coin size={18} /> {item().price.toLocaleString()}
                                  </ShopButton>
                                }
                              >
                                <input
                                  type="color"
                                  value={shownColor()}
                                  aria-label={t`Name colour`}
                                  onInput={(e) => {
                                    const value = e.currentTarget.value;
                                    setDraft(value);
                                    const me = client().user?.id;
                                    if (me) setLocalNameStyle(me, nameStyleOf(p(), { color: value }));
                                    clearTimeout(colorTimer);
                                    colorTimer = setTimeout(
                                      () => run("color", () => shopNameColor(token(), value)).then(() => setDraft(undefined)),
                                      600,
                                    );
                                  }}
                                />
                                <Show when={p().name_style.color}>
                                  <ShopButton
                                    kind="equip"
                                    disabled={busy() === "color"}
                                    onClick={() => run("color", () => shopNameColor(token(), null), () => t`Colour reset`)}
                                  >
                                    <Trans>Reset</Trans>
                                  </ShopButton>
                                </Show>
                              </Show>
                            </ColorRow>
                          </>
                        )}
                      </Show>
                    </>
                  );
                })()}

                {/* Server boosts */}
                <SectionTitle><Trans>Boost a server</Trans></SectionTitle>
                <Footnote style={{ "text-align": "left", "font-size": "13px", "margin-top": "-8px" }}>{boostIntro()}</Footnote>
                <BoostList>
                  <For each={myServers()}>
                    {(server) => {
                      const level = () => boostFor(server.id)?.level ?? 0;
                      const affordable = () => p().balance >= boostPricing().price;
                      return (
                        <BoostRow data-boosted={level() ? "" : undefined}>
                          <Avatar size={40} src={server.animatedIconURL} fallback={server.name} shape="rounded-square" />
                          <div class="info">
                            <strong>{server.name}</strong>
                            <span>
                              <Show when={level()} fallback={<Trans>Not boosted</Trans>}>
                                <Symbol size={14}>rocket_launch</Symbol> {boostLevelText(level())}
                              </Show>
                            </span>
                          </div>
                          <ShopButton
                            kind={!affordable() ? "locked" : boostConfirm() === server.id ? "equip" : "buy"}
                            disabled={!affordable() || busy() === "boost:" + server.id}
                            onClick={() => boost(server.id)}
                          >
                            <Show
                              when={boostConfirm() === server.id}
                              fallback={<><Coin size={18} /> {boostPricing().price.toLocaleString()}</>}
                            >
                              <Trans>Confirm boost</Trans>
                            </Show>
                          </ShopButton>
                        </BoostRow>
                      );
                    }}
                  </For>
                </BoostList>

                {/* Ways to earn */}
                <SectionTitle><Trans>Ways to earn Gang Coins</Trans></SectionTitle>
                <EarnGrid>
                  <Earn>
                    <Symbol>event_available</Symbol>
                    <div>
                      <strong><Trans>Daily check-in</Trans></strong>
                      <span>{earnCheckin(p())}</span>
                    </div>
                  </Earn>
                  <Earn>
                    <Symbol>chat</Symbol>
                    <div>
                      <strong><Trans>Chat with people</Trans></strong>
                      <span>{earnChat(p())}</span>
                    </div>
                  </Earn>
                  <Earn>
                    <Symbol>headset_mic</Symbol>
                    <div>
                      <strong><Trans>Hang out in voice</Trans></strong>
                      <span>{earnVoice(p())}</span>
                    </div>
                  </Earn>
                  <Earn
                    data-clickable=""
                    onClick={() => openModal({ type: "settings", config: "user", context: { page: "referrals" } })}
                  >
                    <Symbol>person_add</Symbol>
                    <div>
                      <strong><Trans>Invite friends</Trans></strong>
                      <span>{earnInvite(p())}</span>
                    </div>
                  </Earn>
                </EarnGrid>

                <SectionTitle><Trans>One-time rewards</Trans></SectionTitle>
                <Milestones>
                  <For each={p().milestones}>
                    {(m) => (
                      <Milestone data-done={m.done ? "" : undefined}>
                        <Symbol size={20}>{m.done ? "check_circle" : "radio_button_unchecked"}</Symbol>
                        <span>{milestoneLabel(m.key)}</span>
                        <MilestoneCoins><Coin size={14} /> {m.coins}</MilestoneCoins>
                      </Milestone>
                    )}
                  </For>
                </Milestones>
                <Footnote>
                  <Trans>Coins from chatting and voice are added every few minutes.</Trans>
                </Footnote>
              </>
            )}
          </Show>
        </Scroll>
      </main>
    </Base>
  );
}

const Base = styled("div", {
  base: { width: "100%", display: "flex", flexDirection: "column", minHeight: 0 },
});

const Scroll = styled("div", {
  base: {
    height: "100%",
    overflowY: "auto",
    padding: "var(--gap-lg) var(--gap-xl) 48px",
    display: "flex",
    flexDirection: "column",
    gap: "var(--gap-lg)",
    scrollbarColor: "var(--md-sys-color-primary) transparent",
  },
});

const Loading = styled("div", {
  base: { padding: "48px", textAlign: "center", color: "var(--md-sys-color-outline)" },
});

const Hero = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "var(--gap-lg)",
    padding: "24px 28px",
    borderRadius: "24px",
    color: "#fff",
    background: "#7c5cff",
  },
});

const HeroLabel = styled("div", {
  base: { fontSize: "13px", fontWeight: 700, opacity: 0.85, textTransform: "uppercase", letterSpacing: "0.06em" },
});

const Balance = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "10px", fontSize: "44px", fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.15 },
});

const HeroSub = styled("div", { base: { fontSize: "13px", opacity: 0.85, marginTop: "4px" } });

const CheckinBox = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: "10px",
  },
});

const Streak = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "6px", fontWeight: 700, fontSize: "14px" },
});

const Toast = styled("div", {
  base: {
    padding: "12px 16px",
    borderRadius: "14px",
    fontWeight: 600,
    background: "var(--md-sys-color-primary-container)",
    color: "var(--md-sys-color-on-primary-container)",
    "&[data-error]": { background: "var(--md-sys-color-error-container)", color: "var(--md-sys-color-on-error-container)" },
  },
});

const SectionTitle = styled("h2", {
  base: { fontSize: "20px", fontWeight: 800, letterSpacing: "-0.02em", marginTop: "8px", color: "var(--md-sys-color-on-surface)" },
});

const Grid = styled("div", {
  base: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "var(--gap-md)" },
});

const Card = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "10px",
    padding: "28px 14px 16px",
    borderRadius: "20px",
    background: "var(--md-sys-color-surface-container)",
    border: "2px solid transparent",
    transition: "var(--transitions-fast) all",
    _hover: { transform: "translateY(-3px)", background: "var(--md-sys-color-surface-container-high)" },
    "&[data-equipped]": {
      borderColor: "#a78bfa",
      background: "rgba(124,92,255,0.12)",
    },
  },
});

const rarity = cva({
  base: {},
  variants: {
    r: {
      common: { background: "rgba(138,138,143,0.2)", color: "#a1a1aa" },
      rare: { background: "rgba(34,211,238,0.18)", color: "#22d3ee" },
      epic: { background: "rgba(167,139,250,0.2)", color: "#a78bfa" },
      legendary: { background: "rgba(245,158,11,0.2)", color: "#fbbf24" },
    },
  },
});

const RarityChip = styled("span", {
  base: {
    position: "absolute",
    top: "10px",
    left: "10px",
    fontSize: "10px",
    fontWeight: 800,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    padding: "2px 8px",
    borderRadius: "999px",
  },
});

const Preview = styled("div", {
  base: { padding: "10px", display: "grid", placeItems: "center" },
});

const ItemName = styled("div", {
  base: { fontWeight: 800, fontSize: "15px", textAlign: "center", color: "var(--md-sys-color-on-surface)" },
});

const SubTitle = styled("h3", {
  base: {
    fontSize: "12px",
    fontWeight: 800,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    color: "var(--md-sys-color-outline)",
    marginBottom: "-6px",
  },
});

const NameHero = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "16px",
    flexWrap: "wrap",
    padding: "20px 24px",
    borderRadius: "20px",
    background: "var(--md-sys-color-surface-container)",
    color: "var(--md-sys-color-on-surface)",
    "& .label": { fontSize: "13px", fontWeight: 700, color: "var(--md-sys-color-outline)" },
    "& .name": { fontSize: "26px", lineHeight: 1.4 },
  },
});

const NamePreview = styled("div", {
  base: {
    minHeight: "64px",
    maxWidth: "100%",
    display: "grid",
    placeItems: "center",
    fontSize: "19px",
    lineHeight: 1.5,
    color: "var(--md-sys-color-on-surface)",
  },
});

const ColorRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    flexWrap: "wrap",
    padding: "16px 20px",
    borderRadius: "20px",
    background: "var(--md-sys-color-surface-container)",
    color: "var(--md-sys-color-on-surface)",
    "& .text": { flex: 1, minWidth: "200px", display: "flex", flexDirection: "column", gap: "2px" },
    "& .text span": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& input[type=color]": {
      width: "48px",
      height: "40px",
      padding: 0,
      border: "none",
      borderRadius: "12px",
      background: "transparent",
      cursor: "pointer",
    },
  },
});

const BoostList = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});

const BoostRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    padding: "12px 14px",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container)",
    color: "var(--md-sys-color-on-surface)",
    "& .info": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column" },
    "& .info strong": { fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
    "& .info span": { display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "13px", color: "var(--md-sys-color-outline)" },
    "&[data-boosted]": {
      background: "linear-gradient(90deg, rgba(124, 92, 255, 0.18), rgba(236, 72, 153, 0.08)), var(--md-sys-color-surface-container)",
    },
    "&[data-boosted] .info span": { color: "#c4b5fd" },
  },
});

const EarnGrid = styled("div", {
  base: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "var(--gap-md)" },
});

const Earn = styled("div", {
  base: {
    display: "flex",
    gap: "12px",
    alignItems: "flex-start",
    padding: "16px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container)",
    color: "var(--md-sys-color-on-surface)",
    "& strong": { display: "block", fontWeight: 700, marginBottom: "2px" },
    "& span": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& > span:first-child": { color: "var(--md-sys-color-primary)" },
    "&[data-clickable]": { cursor: "pointer", _hover: { background: "var(--md-sys-color-surface-container-high)" } },
  },
});

const Milestones = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "6px" },
});

const Milestone = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "10px 14px",
    borderRadius: "12px",
    background: "var(--md-sys-color-surface-container-low)",
    color: "var(--md-sys-color-on-surface)",
    "& > span:first-child": { color: "var(--md-sys-color-outline)" },
    "&[data-done]": { opacity: 0.6 },
    "&[data-done] > span:first-child": { color: "var(--md-sys-color-primary)" },
  },
});

const MilestoneCoins = styled("span", {
  base: { marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: "4px", fontWeight: 700 },
});

const Footnote = styled("div", {
  base: { fontSize: "12px", color: "var(--md-sys-color-outline)", textAlign: "center" },
});

