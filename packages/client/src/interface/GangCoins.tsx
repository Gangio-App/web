import { For, Show, createResource } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { ShopHero } from "@revolt/app/interface/ShopArt";
import { SUPER_COST, boostPricing, fetchShop } from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Header, main } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { HeaderIcon } from "./common/CommonHeader";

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
            subtitle={<Trans>Gangio's reward coin. You earn it just by being around, and spend it on things that make your profile and servers yours.</Trans>}
          >
            <Actions>
              <button class="primary" onClick={() => navigate("/shop")}>
                <Symbol size={18}>storefront</Symbol>
                <Trans>Open Gang Shop</Trans>
              </button>
              <Show when={profile()}>
                {(p) => (
                  <span class="balance">
                    <GangCoin size={20} />
                    {p().balance.toLocaleString()}
                  </span>
                )}
              </Show>
            </Actions>
          </ShopHero>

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
    padding: "20px 24px 56px",
    scrollbarColor: "var(--md-sys-color-outline-variant) transparent",
  },
});

const Inner = styled("div", {
  base: {
    position: "relative",
    maxWidth: "980px",
    width: "100%",
    margin: "-44px auto 0",
    display: "flex",
    flexDirection: "column",
    gap: "24px",
    color: "var(--md-sys-color-on-surface)",
  },
});

const Actions = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    flexWrap: "wrap",
    marginTop: "10px",
    "& .primary": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "40px",
      padding: "0 16px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      color: "#062b22",
      background: "#fff",
      boxShadow: "0 0 0 1px rgba(52, 211, 153, 0.4), 0 8px 26px -6px rgba(52, 211, 153, 0.7)",
      transition: "transform 0.15s, filter 0.15s",
      _hover: { transform: "translateY(-1px)", filter: "brightness(1.04)" },
      _active: { transform: "scale(0.97)" },
    },
    "& .balance": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "40px",
      padding: "0 16px 0 10px",
      borderRadius: "12px",
      fontSize: "16px",
      fontWeight: 800,
      fontVariantNumeric: "tabular-nums",
      color: "#fff",
      background: "rgba(2, 20, 14, 0.45)",
      backdropFilter: "blur(10px)",
      boxShadow: "inset 0 0 0 1px rgba(110, 231, 183, 0.22)",
    },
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
      borderRadius: "18px",
      background: "var(--md-sys-color-surface-container)",
      animation: "gangioFadeUp 0.35s ease-out both",
    },
    "& .ico": { display: "grid", color: "#34d399" },
    "& .num": {
      position: "absolute",
      top: "14px",
      right: "16px",
      fontSize: "28px",
      fontWeight: 900,
      lineHeight: 1,
      color: "color-mix(in srgb, #34d399 22%, transparent)",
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
      margin: 0,
      fontSize: "11px",
      fontWeight: 800,
      textTransform: "uppercase",
      letterSpacing: "0.09em",
      color: "var(--md-sys-color-outline)",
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
      color: "#34d399",
      background: "rgba(16, 185, 129, 0.12)",
    },
    "& .ico.spend": { color: "#fbbf24", background: "rgba(251, 191, 36, 0.12)" },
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
