import { For, Show, createResource } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { SUPER_COST, boostPricing, fetchShop } from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Header, main } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { HeaderIcon } from "./common/CommonHeader";
import { ShopHero } from "./ShopHero";

/**
 * Learn more: what Gang Coins are, how to earn them and what they buy
 */
export function GangCoins() {
  const { t } = useLingui();
  const state = useState();
  const navigate = useNavigate();
  const { openModal } = useModals();
  const [profile] = createResource(() => fetchShop(state.auth.getSession()?.token).catch(() => null));

  const rules = () => profile()?.rules;
  const boostPrice = () => boostPricing().price.toLocaleString();
  const boostDays = () => boostPricing().days;

  const earn = () => [
    {
      icon: "local_fire_department",
      title: t`Daily check-in`,
      text: (() => {
        const bonus = rules()?.checkin_week_bonus;
        return bonus
          ? t`Claim coins once a day in the shop. Keep your streak going and every 7th day gives +${bonus} extra.`
          : t`Claim coins once a day in the shop. Keep your streak going for bigger rewards.`;
      })(),
    },
    {
      icon: "chat",
      title: t`Chat with people`,
      text: (() => {
        const cap = rules()?.chat_daily_cap;
        return cap ? t`Talking in servers and DMs earns coins, up to ${cap} a day.` : t`Talking in servers and DMs earns coins every day.`;
      })(),
    },
    {
      icon: "headset_mic",
      title: t`Hang out in voice`,
      text: (() => {
        const cap = rules()?.voice_daily_cap;
        return cap ? t`Time in voice channels earns coins, up to ${cap} a day.` : t`Time in voice channels earns coins every day.`;
      })(),
    },
    {
      icon: "person_add",
      title: t`Invite friends`,
      text: (() => {
        const reward = rules()?.referral;
        return reward
          ? t`Get ${reward} coins for every friend who joins with your link and verifies their email.`
          : t`Get coins for every friend who joins with your link and verifies their email.`;
      })(),
      onClick: () => openModal({ type: "settings", config: "user", context: { page: "referrals" } }),
    },
    {
      icon: "emoji_events",
      title: t`One-time rewards`,
      text: t`Add a profile picture and bio, connect Spotify or Steam and create your first server for one-time bonuses.`,
    },
  ];

  const spend = () => [
    { icon: "account_circle", title: t`Avatar frames`, text: t`Frames that wrap your avatar everywhere: in chat, the member list and on your profile.` },
    { icon: "format_color_text", title: t`Name styles`, text: t`Glowing effects, fonts and colours for your name.` },
    {
      icon: "bolt",
      title: t`Super reactions`,
      text: (() => {
        const cost = SUPER_COST;
        return t`React with a burst of particles for ${cost} coins. Everyone in the channel sees it.`;
      })(),
    },
    { icon: "redeem", title: t`Gifts`, text: t`Send coins or a shop item to a friend in a DM. They claim it with one click.` },
    {
      icon: "rocket_launch",
      title: t`Server boosts`,
      text: (() => {
        const price = boostPrice();
        const days = boostDays();
        return t`Chip in to a server's boost pool. Every ${price} coins boosts it for ${days} days and unlocks perks for everyone.`;
      })(),
    },
  ];

  return (
    <Base>
      <Header placement="primary">
        <HeaderIcon>
          <Symbol>help</Symbol>
        </HeaderIcon>
        <Trans>Gang Coins</Trans>
      </Header>

      <main class={main()}>
        <Scroll>
          <ShopHero
            title={<Trans>Gang Coins</Trans>}
            lead={<Trans>Gangio's reward coin. You earn it just by being around, and spend it on things that make your profile and servers yours.</Trans>}
            balance={profile() ? profile()!.balance.toLocaleString() : "…"}
            actions={
              <>
              <button class="cta" onClick={() => navigate("/gang-coins/buy")}><Trans>Buy Gang Coins</Trans></button>
              <button class="cta" onClick={() => navigate("/shop")}>
                <Symbol size={18}>storefront</Symbol>
                <Trans>Open Gang Shop</Trans>
              </button>
              </>
            }
          />

          <Inner>
            <Steps>
              <For
                each={[
                  { icon: "waving_hand", title: t`Hang out`, text: t`Chat, join voice and check in daily.` },
                  { icon: "savings", title: t`Collect`, text: t`Coins land in your wallet automatically.` },
                  { icon: "shopping_bag", title: t`Spend`, text: t`Pick up frames, styles, gifts and boosts.` },
                ]}
              >
                {(step, i) => (
                  <div class="step" style={{ "animation-delay": `${i() * 60}ms` }}>
                    <span class="num">{i() + 1}</span>
                    <span class="ico"><Symbol size={24}>{step.icon}</Symbol></span>
                    <strong>{step.title}</strong>
                    <span>{step.text}</span>
                  </div>
                )}
              </For>
            </Steps>

            <Columns>
              <section>
                <h2><Trans>Ways to earn</Trans></h2>
                <List>
                  <For each={earn()}>
                    {(row) => (
                      <div
                        class="row"
                        data-clickable={row.onClick ? "" : undefined}
                        onClick={() => row.onClick?.()}
                      >
                        <span class="ico"><Symbol size={20}>{row.icon}</Symbol></span>
                        <span class="txt">
                          <strong>{row.title}</strong>
                          <span>{row.text}</span>
                        </span>
                        <Show when={row.onClick}>
                          <Symbol size={18}>chevron_right</Symbol>
                        </Show>
                      </div>
                    )}
                  </For>
                </List>
              </section>

              <section>
                <h2><Trans>Ways to spend</Trans></h2>
                <List>
                  <For each={spend()}>
                    {(row) => (
                      <div class="row">
                        <span class="ico spend"><Symbol size={20}>{row.icon}</Symbol></span>
                        <span class="txt">
                          <strong>{row.title}</strong>
                          <span>{row.text}</span>
                        </span>
                      </div>
                    )}
                  </For>
                </List>
              </section>
            </Columns>

            <Note>
              <Symbol size={18}>info</Symbol>
              <span>
                <Trans>Coins from chatting and voice are added every few minutes. Daily limits keep things fair, so spamming won't earn more.</Trans>
              </span>
            </Note>
          </Inner>
        </Scroll>
      </main>
    </Base>
  );
}

const Base = styled("div", {
  base: { position: "relative", width: "100%", display: "flex", flexDirection: "column", minHeight: 0 },
});

const Scroll = styled("div", {
  base: {
    height: "100%",
    overflowY: "auto",
    padding: "0 24px 56px",
    scrollbarColor: "var(--md-sys-color-outline-variant) transparent",
  },
});

const Inner = styled("div", {
  base: {
    position: "relative",
    maxWidth: "980px",
    width: "100%",
    margin: "8px auto 0",
    display: "flex",
    flexDirection: "column",
    gap: "24px",
    color: "var(--md-sys-color-on-surface)",
  },
});

const Steps = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: "12px",
    "@media (max-width: 720px)": { gridTemplateColumns: "1fr" },
    "& .step": {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      gap: "6px",
      padding: "18px",
      borderRadius: "16px",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
      animation: "gangioFadeUp 0.35s ease-out both",
    },
    "& .ico": { display: "grid", color: "#a996ff" },
    "& .num": {
      position: "absolute",
      top: "16px",
      right: "18px",
      fontFamily: "\"Boldonse\", var(--fonts-primary, sans-serif)",
      fontSize: "22px",
      fontWeight: 400,
      lineHeight: 1,
      color: "color-mix(in srgb, var(--md-sys-color-on-surface) 14%, transparent)",
    },
    "& strong": { fontSize: "15px" },
    "& .step > span:last-child": { fontSize: "13px", lineHeight: 1.45, color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Columns = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "24px",
    "@media (max-width: 820px)": { gridTemplateColumns: "1fr" },
    "& section": { display: "flex", flexDirection: "column", gap: "10px" },
    "& h2": {
      margin: "0 0 4px",
      fontSize: "20px",
      fontWeight: 800,
      letterSpacing: "-0.01em",
      color: "var(--md-sys-color-on-surface)",
    },
  },
});

const List = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    "& .row": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "12px 14px",
      borderRadius: "14px",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
      transition: "background 0.15s",
    },
    "& .row[data-clickable]": { cursor: "pointer", _hover: { background: "var(--md-sys-color-surface-container-high)" } },
    "& .ico": {
      display: "grid",
      placeItems: "center",
      width: "36px",
      height: "36px",
      flexShrink: 0,
      borderRadius: "11px",
      color: "#a996ff",
      background: "color-mix(in srgb, #7C5CFF 14%, transparent)",
    },
    "& .ico.spend": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
    "& .txt": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
    "& .txt strong": { fontSize: "14px" },
    "& .txt span": { fontSize: "13px", lineHeight: 1.45, color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Note = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "10px",
    padding: "12px 14px",
    borderRadius: "14px",
    fontSize: "13px",
    lineHeight: 1.5,
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-low)",
  },
});
