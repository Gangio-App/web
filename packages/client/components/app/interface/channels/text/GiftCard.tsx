import { Match, Show, Switch, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  claimGenesisGift,
  claimGift,
  genesisGiftInfo,
  giftInfo,
  refreshFrames,
  refreshNames,
  triggerGenesisGiftPopup,
  triggerShopGiftPopup,
} from "@revolt/common/lib/gangio";
import { markGenesis } from "@revolt/app/interface/GenesisIcon";
import { RARITY_RGB, ShopItemPreview } from "@revolt/app/interface/ShopItemPreview";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { GangCoin } from "../../GangCoin";

/**
 * A Gang Shop gift sent in a DM, claimable by the recipient
 */
export function GiftCard(props: { id: string }) {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const token = () => state.auth.getSession()?.token;

  const [info, { mutate }] = createResource(
    () => props.id,
    (id) => giftInfo(token(), id).catch(() => null),
  );
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();

  async function claim() {
    const g = info();
    if (!g || busy()) return;
    setBusy(true);
    setError();
    try {
      await claimGift(token(), props.id);
      const claimed = { ...g, status: "claimed" as const };
      mutate(() => claimed);
      refreshFrames();
      refreshNames();
      triggerShopGiftPopup(claimed);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const sender = () => {
    const u = client().users.get(info()?.from ?? "");
    return u?.displayName ?? u?.username ?? t`Someone`;
  };
  const coinsText = (n: number) => {
    const amount = n.toLocaleString();
    return t`${amount} Gang Coins`;
  };
  const fromText = () => {
    const name = sender();
    return t`${name} sent you a gift`;
  };

  return (
    <Show
      when={info()}
      fallback={
        <Card data-dim="">
          <Trans>Gift unavailable</Trans>
        </Card>
      }
    >
      {(g) => {
        const rc = () => RARITY_RGB[g().item?.rarity ?? "epic"] ?? RARITY_RGB.epic;
        return (
          <Card
            style={{ "--rc": rc() }}
            data-claimed={g().status !== "pending" ? "" : undefined}
            data-mine={g().mine && g().status === "pending" ? "" : undefined}
          >
            <Art>
              <Switch>
                <Match when={g().coins}>
                  <GangCoin size={44} />
                </Match>
                <Match when={g().item}>
                  {(item) => (
                    <ShopItemPreview
                      item={item()}
                      user={{
                        animatedAvatarURL: client().user?.animatedAvatarURL,
                        displayName: client().user?.displayName,
                      }}
                      size="sm"
                    />
                  )}
                </Match>
              </Switch>
              <Show when={g().status === "pending"}>
                <span class="ribbon" aria-hidden="true">
                  <Symbol size={12} fill>redeem</Symbol>
                </span>
              </Show>
            </Art>

            <Body>
              <Eyebrow>
                {g().mine ? fromText() : <Trans>You sent a gift</Trans>}
              </Eyebrow>
              <Title>
                {g().coins ? coinsText(g().coins!) : (g().bundle?.name ?? g().item?.name)}
              </Title>
              <Show when={error()}>
                <ErrorText>{error()}</ErrorText>
              </Show>
            </Body>

            <Switch>
              <Match when={g().status === "claimed"}>
                <Status>
                  ✓ <Trans>Claimed</Trans>
                </Status>
              </Match>
              <Match when={g().status === "refunded"}>
                <Status>
                  <Trans>Expired</Trans>
                </Status>
              </Match>
              <Match when={g().mine}>
                <ClaimButton disabled={busy()} onClick={claim}>
                  <Trans>Claim</Trans>
                </ClaimButton>
              </Match>
              <Match when={!g().mine}>
                <Status>
                  <Trans>Waiting</Trans>
                </Status>
              </Match>
            </Switch>
          </Card>
        );
      }}
    </Show>
  );
}

const Card = styled("div", {
  base: {
    "--rc": "124, 92, 255",
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: "14px",
    width: "min(410px, 100%)",
    marginBlock: "4px",
    padding: "12px 14px 12px 12px",
    borderRadius: "18px",
    color: "var(--md-sys-color-on-surface)",
    background:
      "radial-gradient(circle at 0% 50%, rgba(var(--rc), 0.16), transparent 60%), var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px rgba(var(--rc), 0.34)",
    "&[data-mine]": {
      boxShadow:
        "inset 0 0 0 1.5px rgba(var(--rc), 0.55), 0 8px 24px rgba(var(--rc), 0.18)",
    },
    "&[data-claimed]": {
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)",
    },
    "&[data-dim]": {
      background: "var(--md-sys-color-surface-container)",
      color: "var(--md-sys-color-outline)",
      fontSize: "13px",
    },
  },
});

const Art = styled("div", {
  base: {
    position: "relative",
    flexShrink: 0,
    width: "70px",
    height: "64px",
    borderRadius: "14px",
    display: "grid",
    placeItems: "center",
    overflow: "hidden",
    background: "rgba(0, 0, 0, 0.28)",
    boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.07)",
    "& .ribbon": {
      position: "absolute",
      top: "4px",
      right: "4px",
      width: "20px",
      height: "20px",
      borderRadius: "50%",
      display: "grid",
      placeItems: "center",
      color: "#fff",
      background: "rgb(var(--rc))",
      boxShadow: "0 2px 6px rgba(0,0,0,0.4)",
    },
  },
});

const Body = styled("div", {
  base: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
});

const Eyebrow = styled("div", {
  base: {
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--md-sys-color-on-surface-variant)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
});

const Title = styled("div", {
  base: { fontSize: "16px", fontWeight: 800, letterSpacing: "-0.01em" },
});

const ErrorText = styled("div", {
  base: { fontSize: "12px", color: "var(--md-sys-color-error)" },
});

const ClaimButton = styled("button", {
  base: {
    flexShrink: 0,
    padding: "9px 18px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    fontWeight: 800,
    fontSize: "14px",
    color: "var(--md-sys-color-on-primary)",
    background: "var(--md-sys-color-primary)",
    transition: "transform 0.15s, filter 0.15s",
    _hover: { transform: "translateY(-1px)", filter: "brightness(1.08)" },
    _disabled: { opacity: 0.6, cursor: "default", transform: "none" },
  },
});

const Status = styled("div", {
  base: {
    flexShrink: 0,
    fontSize: "13px",
    fontWeight: 700,
    color: "var(--md-sys-color-outline)",
    paddingInline: "6px",
  },
});

/**
 * A Genesis Membership gift sent in a DM, claimable with a celebration popup
 */
export function GenesisGiftCard(props: { id: string }) {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const token = () => state.auth.getSession()?.token;

  const [info, { mutate }] = createResource(
    () => props.id,
    (id) => genesisGiftInfo(token(), id).catch(() => null),
  );
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();

  async function claim() {
    const g = info();
    if (!g || busy()) return;
    setBusy(true);
    setError();
    try {
      await claimGenesisGift(token(), props.id);
      mutate((cur) => (cur ? { ...cur, status: "claimed" } : cur));
      const meId = client().user?.id;
      if (meId) markGenesis(meId);
      triggerGenesisGiftPopup({
        id: g.id,
        from: g.from,
        from_name: g.from_name,
        from_username: null,
        days: g.days,
        at: g.at,
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Show
      when={info()}
      fallback={
        <Card data-dim="">
          <Trans>Genesis gift unavailable</Trans>
        </Card>
      }
    >
      {(g) => {
        const dur = () => (g().days >= 365 ? t`1 Year of Genesis` : t`1 Month of Genesis`);
        const fromText = () => {
          const name = g().from_name;
          return t`${name} gifted you Genesis Membership`;
        };
        return (
          <GenesisDMCard data-claimed={g().status !== "pending" ? "" : undefined}>
            <div class="crest">
              <img src="/assets/badges/genesis-tier-1.svg" alt="" />
            </div>
            <Body>
              <Eyebrow>
                {g().mine ? fromText() : <Trans>You gifted Genesis Membership</Trans>}
              </Eyebrow>
              <Title>{dur()}</Title>
              <Show when={error()}>
                <ErrorText>{error()}</ErrorText>
              </Show>
            </Body>
            <Switch>
              <Match when={g().status === "claimed"}>
                <Status>
                  ✓ <Trans>Activated</Trans>
                </Status>
              </Match>
              <Match when={g().status === "refunded"}>
                <Status>
                  <Trans>Refunded</Trans>
                </Status>
              </Match>
              <Match when={g().mine && g().status === "pending"}>
                <GenesisClaimBtn disabled={busy()} onClick={claim}>
                  <Show when={!busy()} fallback={<Trans>Activating…</Trans>}>
                    <Trans>Activate</Trans>
                  </Show>
                </GenesisClaimBtn>
              </Match>
              <Match when={!g().mine && g().status === "pending"}>
                <Status>
                  <Trans>Pending</Trans>
                </Status>
              </Match>
            </Switch>
          </GenesisDMCard>
        );
      }}
    </Show>
  );
}

const GenesisDMCard = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    padding: "14px 18px",
    marginTop: "6px",
    maxWidth: "460px",
    borderRadius: "16px",
    border: "1px solid rgba(168, 85, 247, 0.35)",
    background: "linear-gradient(135deg, rgba(124, 92, 255, 0.16), rgba(192, 38, 211, 0.12))",
    boxShadow: "0 10px 30px -12px rgba(124, 92, 255, 0.45)",
    "& .crest": {
      width: "48px",
      height: "48px",
      flexShrink: 0,
      display: "grid",
      placeItems: "center",
      borderRadius: "12px",
      background: "rgba(124, 92, 255, 0.22)",
      "& img": { width: "36px", height: "36px" },
    },
    "&[data-claimed]": { opacity: 0.78 },
  },
});

const GenesisClaimBtn = styled("button", {
  base: {
    flexShrink: 0,
    padding: "9px 18px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    fontWeight: 800,
    fontSize: "13.5px",
    color: "#fff",
    background: "linear-gradient(135deg, #7c5cff 0%, #c026d3 100%)",
    boxShadow: "0 6px 18px -4px rgba(168, 85, 247, 0.6)",
    transition: "transform 0.15s, filter 0.15s",
    _hover: { transform: "translateY(-1px)", filter: "brightness(1.08)" },
    _disabled: { opacity: 0.6, cursor: "default", transform: "none" },
  },
});
